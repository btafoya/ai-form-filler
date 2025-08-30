import type { NextApiRequest, NextApiResponse } from 'next';
import database from '@/lib/database';
import FormFiller from '@/lib/services/formFiller';
import GoogleSheetsService from '@/lib/services/googleSheets';
import logger from '@/lib/utils/logger';
import { withValidation, schemas } from '@/lib/utils/validation';
import type { FormFillRequest, Job, ApiError } from '@/lib/types';

async function fillHandler(
  req: NextApiRequest,
  res: NextApiResponse<Job | ApiError>
) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { url, data, useGoogleSheets } = req.body as FormFillRequest;

  try {
    logger.info('Starting form fill', { url, hasData: !!data, useGoogleSheets });
    
    // Create job
    const jobId = `fill-${Date.now()}`;
    await database.createJob(jobId, 'fill', { url });
    await database.logActivity('fill', `Starting form fill for ${url}`);

    // Initialize form filler
    const formFiller = new FormFiller();
    
    // Get form data from Google Sheets if requested
    let formData = data || {};
    if (useGoogleSheets) {
      const sheetsService = new GoogleSheetsService();
      const sheetId = process.env.GOOGLE_SHEET_ID;
      const formFieldsSheet = process.env.GOOGLE_SHEET_FORM_FIELDS_NAME || 'Form Fields';
      
      if (sheetId) {
        try {
          // Get form data from Form Fields sheet 
          // Row 1 contains keys, Row 2 contains values
          // Using 1:2 to get all columns dynamically
          const range = `'${formFieldsSheet}'!1:2`;
          const sheetData = await sheetsService.getValues(sheetId, range);
          
          if (sheetData && sheetData.length >= 2) {
            const keys = sheetData[0];  // Row 1: field keys
            const values = sheetData[1]; // Row 2: field values
            
            // Create key-value pairs from the two rows
            for (let i = 0; i < keys.length; i++) {
              if (keys[i] && values[i] !== undefined) {
                formData[keys[i]] = values[i] || '';
              }
            }
            
            logger.info('Form data loaded from Google Sheets', { 
              sheet: formFieldsSheet,
              fieldsCount: Object.keys(formData).length,
              fields: Object.keys(formData)
            });
          } else {
            logger.warn('Form Fields sheet does not have the expected format (2 rows minimum)');
          }
        } catch (error) {
          logger.error('Failed to load form data from Google Sheets', { 
            error: error instanceof Error ? error.message : 'Unknown error' 
          });
          // Continue with empty or provided data
        }
      }
    }
    
    // Set form data if we have any
    if (Object.keys(formData).length > 0) {
      formFiller.setFormData(formData);
    }

    // Start form filling in background
    formFiller.fillForm(url).then(async (result) => {
      // Save to Google Sheets if configured
      const sheetsService = new GoogleSheetsService();
      const sheetId = process.env.GOOGLE_SHEET_ID;
      const formResultsSheet = process.env.GOOGLE_SHEET_FORM_COMPETION_RESULTS_NAME || 'Form Completion Results';
      
      if (result.success) {
        logger.info('Form fill completed successfully', { jobId, url, fieldsFilled: result.fieldsFilled });
        await database.updateJob(jobId, 'completed', result);
        await database.logFormFill(url, true, result.fieldsFilled || 0);
        await database.logActivity('success', `Successfully filled form at ${url}`);
        
        // Save successful result to Google Sheets
        if (sheetId) {
          try {
            const resultRow = [[
              url,
              'Success',
              result.fieldsFilled || 0,
              new Date().toISOString(),
              result.formData ? JSON.stringify(result.formData) : '',
              jobId
            ]];
            
            const range = `'${formResultsSheet}'!A:F`;
            await sheetsService.appendToSheet(sheetId, range, resultRow);
            logger.info('Form fill result saved to Google Sheets', { sheet: formResultsSheet });
          } catch (error) {
            logger.error('Failed to save form fill result to Google Sheets', { 
              error: error instanceof Error ? error.message : 'Unknown error' 
            });
          }
        }
      } else {
        logger.error('Form fill failed', { jobId, url, error: result.error });
        await database.updateJob(jobId, 'failed', null, result.error);
        await database.logFormFill(url, false, 0, result.error);
        await database.logActivity('error', `Failed to fill form at ${url}: ${result.error}`);
        
        // Save failed result to Google Sheets
        if (sheetId) {
          try {
            const resultRow = [[
              url,
              'Failed',
              0,
              new Date().toISOString(),
              result.error || 'Unknown error',
              jobId
            ]];
            
            const range = `'${formResultsSheet}'!A:F`;
            await sheetsService.appendToSheet(sheetId, range, resultRow);
            logger.info('Form fill failure saved to Google Sheets', { sheet: formResultsSheet });
          } catch (error) {
            logger.error('Failed to save form fill failure to Google Sheets', { 
              error: error instanceof Error ? error.message : 'Unknown error' 
            });
          }
        }
      }
    }).catch(async (error) => {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Form fill error', { jobId, url, error: errorMessage });
      await database.updateJob(jobId, 'failed', null, errorMessage);
      await database.logFormFill(url, false, 0, errorMessage);
      await database.logActivity('error', `Form fill error: ${errorMessage}`);
      
      // Save error to Google Sheets
      const sheetsService = new GoogleSheetsService();
      const sheetId = process.env.GOOGLE_SHEET_ID;
      const formResultsSheet = process.env.GOOGLE_SHEET_FORM_COMPETION_RESULTS_NAME || 'Form Completion Results';
      
      if (sheetId) {
        try {
          const resultRow = [[
            url,
            'Error',
            0,
            new Date().toISOString(),
            errorMessage,
            jobId
          ]];
          
          const range = `'${formResultsSheet}'!A:F`;
          await sheetsService.appendToSheet(sheetId, range, resultRow);
          logger.info('Form fill error saved to Google Sheets', { sheet: formResultsSheet });
        } catch (sheetError) {
          logger.error('Failed to save form fill error to Google Sheets', { 
            error: sheetError instanceof Error ? sheetError.message : 'Unknown error' 
          });
        }
      }
    });

    const response: Job = {
      id: jobId,
      type: 'fill',
      status: 'running',
      url,
      started_at: new Date().toISOString()
    };
    
    res.status(200).json(response);
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    logger.error('Form fill API error', { error: errorMessage });
    await database.logActivity('error', `Form fill API error: ${errorMessage}`);
    res.status(500).json({ error: 'Failed to start form filling' });
  }
}

export default withValidation(schemas.formFill, fillHandler);