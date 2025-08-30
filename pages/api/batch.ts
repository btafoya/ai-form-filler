import type { NextApiRequest, NextApiResponse } from 'next';
import database from '@/lib/database';
import FormFiller from '@/lib/services/formFiller';
import GoogleSheetsService from '@/lib/services/googleSheets';
import logger from '@/lib/utils/logger';
import { withValidation, schemas } from '@/lib/utils/validation';
import type { BatchProcessRequest, Job, ApiError } from '@/lib/types';

async function batchHandler(
  req: NextApiRequest,
  res: NextApiResponse<Job | ApiError>
) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { urls, useGoogleSheets, sheetRange } = req.body as BatchProcessRequest;

  try {
    let urlList: string[] = urls || [];
    
    logger.info('Starting batch processing', { 
      urlCount: urlList.length, 
      useGoogleSheets, 
      sheetRange 
    });

    // Get URLs from Google Sheets if requested
    if (useGoogleSheets) {
      const sheetsService = new GoogleSheetsService();
      const sheetId = process.env.GOOGLE_SHEET_ID;
      
      if (!sheetId) {
        return res.status(500).json({ error: 'Google Sheet ID not configured' });
      }

      try {
        // Use the Form Fields sheet for batch URLs
        const formFieldsSheet = process.env.GOOGLE_SHEET_FORM_FIELDS_NAME || 'Form Fields';
        const defaultRange = sheetRange || `'${formFieldsSheet}'!A:A`;
        const sheetUrls = await sheetsService.getURLs(sheetId, defaultRange);
        urlList = sheetUrls.filter((url: string) => url && url.startsWith('http'));
      } catch (error) {
        logger.error('Failed to fetch URLs from Google Sheets', { 
          error: error instanceof Error ? error.message : 'Unknown error' 
        });
        return res.status(500).json({ error: 'Failed to fetch URLs from Google Sheets' });
      }
    }

    if (urlList.length === 0) {
      return res.status(400).json({ error: 'No URLs provided' });
    }

    // Create batch job
    const jobId = `batch-${Date.now()}`;
    await database.createJob(jobId, 'batch', { 
      total: urlList.length,
      useGoogleSheets 
    });
    await database.logActivity('batch', `Starting batch processing for ${urlList.length} URLs`);

    // Process batch in background
    processBatch(jobId, urlList);

    const response: Job = { 
      id: jobId,
      type: 'batch',
      status: 'running',
      result: {
        total: urlList.length,
        processed: 0,
        successful: 0,
        failed: 0
      },
      started_at: new Date().toISOString()
    };
    
    res.status(200).json(response);
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    logger.error('Batch API error', { error: errorMessage });
    await database.logActivity('error', `Batch API error: ${errorMessage}`);
    res.status(500).json({ error: 'Failed to start batch processing' });
  }
}

async function processBatch(jobId: string, urls: string[]) {
  const formFiller = new FormFiller();
  const sheetsService = new GoogleSheetsService();
  const sheetId = process.env.GOOGLE_SHEET_ID;
  const formResultsSheet = process.env.GOOGLE_SHEET_FORM_COMPETION_RESULTS_NAME || 'Form Completion Results';
  
  let processed = 0;
  let successful = 0;
  let failed = 0;
  const results: any[] = [];

  for (const url of urls) {
    try {
      const result = await formFiller.fillForm(url);
      processed++;
      
      if (result.success) {
        successful++;
        logger.debug('Batch URL processed successfully', { url, fieldsFilled: result.fieldsFilled });
        await database.logFormFill(url, true, result.fieldsFilled || 0);
        
        // Collect result for Google Sheets
        results.push([
          url,
          'Success',
          result.fieldsFilled || 0,
          new Date().toISOString(),
          result.formData ? JSON.stringify(result.formData) : '',
          jobId
        ]);
      } else {
        failed++;
        logger.warn('Batch URL processing failed', { url, error: result.error });
        await database.logFormFill(url, false, 0, result.error);
        
        // Collect error result for Google Sheets
        results.push([
          url,
          'Failed',
          0,
          new Date().toISOString(),
          result.error || 'Unknown error',
          jobId
        ]);
      }

      // Update job progress
      await database.updateJob(jobId, 'running', {
        total: urls.length,
        processed,
        successful,
        failed,
        currentUrl: url
      });
    } catch (error) {
      processed++;
      failed++;
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Failed to process batch URL', { url, error: errorMessage });
      await database.logFormFill(url, false, 0, errorMessage);
      
      // Collect error result for Google Sheets
      results.push([
        url,
        'Error',
        0,
        new Date().toISOString(),
        errorMessage,
        jobId
      ]);
    }
  }

  // Save results to Google Sheets if configured
  if (sheetId && results.length > 0) {
    try {
      // Add headers if this is the first batch
      const headers = ['URL', 'Status', 'Fields Filled', 'Timestamp', 'Details', 'Job ID'];
      const range = `'${formResultsSheet}'!A:F`;
      
      // Check if sheet is empty
      const existingData = await sheetsService.getValues(sheetId, range);
      if (!existingData || existingData.length === 0) {
        // Add headers first
        await sheetsService.updateSheet(sheetId, `'${formResultsSheet}'!A1:F1`, [headers]);
        // Add data starting from row 2
        await sheetsService.appendToSheet(sheetId, `'${formResultsSheet}'!A2:F`, results);
      } else {
        // Append to existing data
        await sheetsService.appendToSheet(sheetId, range, results);
      }
      
      logger.info('Batch results saved to Google Sheets', { 
        sheet: formResultsSheet,
        rowsAdded: results.length 
      });
    } catch (error) {
      logger.error('Failed to save batch results to Google Sheets', { 
        error: error instanceof Error ? error.message : 'Unknown error' 
      });
    }
  }

  // Mark job as completed
  await database.updateJob(jobId, 'completed', {
    total: urls.length,
    processed,
    successful,
    failed
  });
  
  logger.info('Batch processing completed', { 
    jobId, 
    total: urls.length, 
    successful, 
    failed 
  });
  
  await database.logActivity('batch', 
    `Batch completed: ${successful}/${urls.length} successful`
  );
}

export default withValidation(schemas.batchProcess, batchHandler);