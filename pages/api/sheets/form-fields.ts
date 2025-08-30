import type { NextApiRequest, NextApiResponse } from 'next';
import GoogleSheetsService from '@/lib/services/googleSheets';
import logger from '@/lib/utils/logger';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  const sheetsService = new GoogleSheetsService();
  const sheetId = process.env.GOOGLE_SHEET_ID;
  const formFieldsSheet = process.env.GOOGLE_SHEET_FORM_FIELDS_NAME || 'Form Fields';
  
  if (!sheetId) {
    return res.status(500).json({ error: 'Google Sheet ID not configured' });
  }

  if (req.method === 'GET') {
    // Get current Form Fields from the sheet
    try {
      const range = `'${formFieldsSheet}'!1:2`;
      const sheetData = await sheetsService.getValues(sheetId, range);
      
      const fields: Record<string, string> = {};
      
      if (sheetData && sheetData.length >= 2) {
        const keys = sheetData[0];   // Row 1: field keys
        const values = sheetData[1]; // Row 2: field values
        
        // Create key-value pairs
        for (let i = 0; i < keys.length; i++) {
          if (keys[i]) {
            fields[keys[i]] = values[i] || '';
          }
        }
      }
      
      logger.info('Form fields retrieved from Google Sheets', { 
        sheet: formFieldsSheet,
        fieldCount: Object.keys(fields).length 
      });
      
      res.status(200).json({ 
        success: true,
        fields,
        count: Object.keys(fields).length
      });
      
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Failed to get form fields from Google Sheets', { error: errorMessage });
      res.status(500).json({ error: 'Failed to get form fields' });
    }
    
  } else if (req.method === 'POST') {
    // Update Form Fields sheet with new fields
    const { fields } = req.body;
    
    if (!fields || typeof fields !== 'object') {
      return res.status(400).json({ error: 'Fields object is required' });
    }
    
    try {
      // Get current fields first
      const range = `'${formFieldsSheet}'!1:2`;
      const currentData = await sheetsService.getValues(sheetId, range);
      
      let keys: string[] = [];
      let values: string[] = [];
      
      if (currentData && currentData.length >= 2) {
        keys = currentData[0] || [];
        values = currentData[1] || [];
      }
      
      // Add new fields
      Object.entries(fields).forEach(([key, value]) => {
        const existingIndex = keys.indexOf(key);
        if (existingIndex === -1) {
          // New field - add to the end
          keys.push(key);
          values.push(value);
        } else {
          // Update existing field value if provided
          if (value) {
            values[existingIndex] = value;
          }
        }
      });
      
      // Update the sheet with combined data
      const updatedData = [keys, values];
      await sheetsService.updateSheet(sheetId, range, updatedData);
      
      logger.info('Form Fields sheet updated', { 
        sheet: formFieldsSheet,
        newFields: Object.keys(fields).length,
        totalFields: keys.length 
      });
      
      res.status(200).json({ 
        success: true,
        message: 'Form Fields sheet updated successfully',
        totalFields: keys.length
      });
      
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Failed to update Form Fields sheet', { error: errorMessage });
      res.status(500).json({ error: 'Failed to update Form Fields sheet' });
    }
    
  } else {
    res.status(405).json({ error: 'Method not allowed' });
  }
}