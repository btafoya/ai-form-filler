import type { NextApiRequest, NextApiResponse } from 'next';
import GoogleSheetsService from '@/lib/services/googleSheets';
import database from '@/lib/database';
import logger from '@/lib/utils/logger';
import axios from 'axios';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const results = {
    googlePlaces: { success: false, message: '' },
    googleSheets: { success: false, message: '' },
    database: { success: false, message: '' }
  };

  try {
    // Test Google Places API
    try {
      const apiKey = process.env.GOOGLE_PLACES_API_KEY;
      if (apiKey) {
        const testUrl = `https://maps.googleapis.com/maps/api/place/nearbysearch/json?location=28.5383,-81.3792&radius=1000&type=restaurant&key=${apiKey}`;
        const response = await axios.get(testUrl);
        if (response.data.status === 'OK' || response.data.status === 'ZERO_RESULTS') {
          results.googlePlaces.success = true;
          results.googlePlaces.message = 'API key is valid';
        } else {
          results.googlePlaces.message = `API returned: ${response.data.status}`;
        }
      } else {
        results.googlePlaces.message = 'API key not configured';
      }
    } catch (error) {
      results.googlePlaces.message = error instanceof Error ? error.message : 'Test failed';
    }

    // Test Google Sheets
    try {
      const sheetId = process.env.GOOGLE_SHEET_ID;
      if (sheetId && process.env.GOOGLE_SERVICE_ACCOUNT_KEY_PATH) {
        const sheetsService = new GoogleSheetsService();
        await sheetsService.getSpreadsheetMetadata(sheetId);
        results.googleSheets.success = true;
        results.googleSheets.message = 'Connected successfully';
      } else {
        results.googleSheets.message = 'Sheet ID or service account not configured';
      }
    } catch (error: any) {
      if (error?.message?.includes('permission')) {
        results.googleSheets.message = 'Service account needs access to the sheet';
      } else {
        results.googleSheets.message = error instanceof Error ? error.message : 'Connection failed';
      }
    }

    // Test Database
    try {
      await database.getStatistics();
      results.database.success = true;
      results.database.message = 'Database is operational';
    } catch (error) {
      results.database.message = error instanceof Error ? error.message : 'Database error';
    }

    logger.info('Service tests completed', results);
    
    res.status(200).json(results);
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    logger.error('Failed to test services', { error: errorMessage });
    res.status(500).json({ error: 'Failed to test services' });
  }
}