import type { NextApiRequest, NextApiResponse } from 'next';
import GoogleSheetsService from '@/lib/services/googleSheets';
import logger from '@/lib/utils/logger';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const sheetId = process.env.GOOGLE_SHEET_ID;
    
    if (!sheetId) {
      logger.error('Google Sheet ID not configured');
      return res.status(500).json({ error: 'Google Sheet ID not configured' });
    }
    
    const sheetsService = new GoogleSheetsService();
    
    // Try to get the spreadsheet metadata to test connection
    const metadata = await sheetsService.getSpreadsheetMetadata(sheetId);
    
    logger.info('Google Sheets connection test successful', { 
      title: metadata.title,
      sheets: metadata.sheets?.map((s: any) => s.properties?.title)
    });
    
    res.status(200).json({ 
      connected: true,
      spreadsheetTitle: metadata.title,
      availableSheets: metadata.sheets?.map((s: any) => s.properties?.title) || []
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    logger.error('Google Sheets connection test failed', { error: errorMessage });
    res.status(500).json({ 
      connected: false,
      error: errorMessage 
    });
  }
}