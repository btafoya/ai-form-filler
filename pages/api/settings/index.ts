import type { NextApiRequest, NextApiResponse } from 'next';
import database from '@/lib/database';
import logger from '@/lib/utils/logger';
import fs from 'fs';
import path from 'path';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method === 'GET') {
    try {
      // Get current settings from environment variables and database
      const settings = {
        googlePlacesApiKey: process.env.GOOGLE_PLACES_API_KEY ? '***' + process.env.GOOGLE_PLACES_API_KEY.slice(-4) : '',
        googleSheetId: process.env.GOOGLE_SHEET_ID || '',
        googleServiceAccountPath: process.env.GOOGLE_SERVICE_ACCOUNT_KEY_PATH || '',
        headless: process.env.HEADLESS || 'true',
        defaultRadius: '25',
        defaultTimeout: '30000',
        maxRetries: '3',
        enableLogging: 'true',
        logLevel: 'info',
        // New sheet names from env
        formFieldsSheetName: process.env.GOOGLE_SHEET_FORM_FIELDS_NAME || 'Form Fields',
        formResultsSheetName: process.env.GOOGLE_SHEET_FORM_COMPETION_RESULTS_NAME || 'Form Completion Results',
        searchResultsSheetName: process.env.GOOGLE_SHEET_SEARCH_RESULTS_NAME || 'Search Results'
      };
      
      // Get any stored settings from database
      const storedSettings = await database.getSettings();
      
      logger.info('Settings retrieved');
      
      res.status(200).json({
        ...settings,
        ...storedSettings
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Failed to get settings', { error: errorMessage });
      res.status(500).json({ error: 'Failed to get settings' });
    }
  } else if (req.method === 'POST') {
    try {
      const updates = req.body;
      
      // Save settings to database
      for (const [key, value] of Object.entries(updates)) {
        if (key !== 'googlePlacesApiKey' || !value.toString().includes('***')) {
          await database.saveSetting(key, value.toString());
        }
      }
      
      logger.info('Settings updated', { count: Object.keys(updates).length });
      await database.logActivity('settings', 'Settings updated');
      
      res.status(200).json({ success: true });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Failed to save settings', { error: errorMessage });
      res.status(500).json({ error: 'Failed to save settings' });
    }
  } else {
    res.status(405).json({ error: 'Method not allowed' });
  }
}