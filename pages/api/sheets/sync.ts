import type { NextApiRequest, NextApiResponse } from 'next';
import database from '@/lib/database';
import GoogleSheetsService from '@/lib/services/googleSheets';
import logger from '@/lib/utils/logger';
import type { Shelter } from '@/lib/types';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { action, range } = req.body;
  
  // Use the sheet names from environment variables
  const searchResultsSheet = process.env.GOOGLE_SHEET_SEARCH_RESULTS_NAME || 'Search Results';
  const defaultRange = range || `'${searchResultsSheet}'!A:K`;

  if (!action || !['import', 'export'].includes(action)) {
    return res.status(400).json({ error: 'Invalid action. Must be "import" or "export"' });
  }

  try {
    const sheetId = process.env.GOOGLE_SHEET_ID;
    
    if (!sheetId) {
      logger.error('Google Sheet ID not configured');
      return res.status(500).json({ error: 'Google Sheet ID not configured' });
    }
    
    const sheetsService = new GoogleSheetsService();
    
    if (action === 'export') {
      // Export shelters to Google Sheets
      logger.info('Starting export to Google Sheets', { range });
      
      // Get all shelters from database
      const shelters = await database.getAllShelters();
      
      if (!shelters || shelters.length === 0) {
        return res.status(400).json({ error: 'No shelters found to export' });
      }
      
      // Format data for spreadsheet
      const headers = [
        'Name',
        'Address', 
        'Phone',
        'Website',
        'Google Maps',
        'Rating',
        'Reviews',
        'Has Surrender Form',
        'Surrender Form URL',
        'Has Foster Form',
        'Foster Form URL'
      ];
      
      const rows = shelters.map((shelter: Shelter) => [
        shelter.name,
        shelter.address,
        shelter.phone || '',
        shelter.website || '',
        shelter.google_maps_url,
        shelter.rating || '',
        shelter.review_count || '',
        shelter.has_adoption_form ? 'Yes' : 'No', // adoption_form is actually surrender form
        shelter.adoption_form_url || '',
        shelter.has_foster_form ? 'Yes' : 'No',
        shelter.foster_form_url || ''
      ]);
      
      const values = [headers, ...rows];
      
      // Update the sheet
      await sheetsService.updateSheet(sheetId, range, values);
      
      logger.info('Export to Google Sheets completed', { 
        count: shelters.length,
        range 
      });
      
      await database.logActivity('sheets', `Exported ${shelters.length} shelters to Google Sheets`);
      
      res.status(200).json({ 
        success: true,
        action: 'export',
        count: shelters.length,
        range
      });
      
    } else {
      // Import shelters from Google Sheets
      logger.info('Starting import from Google Sheets', { range });
      
      // Get data from sheet
      const data = await sheetsService.getValues(sheetId, range);
      
      if (!data || data.length <= 1) {
        return res.status(400).json({ error: 'No data found in sheet' });
      }
      
      // Skip header row and process data
      const rows = data.slice(1);
      let imported = 0;
      
      for (const row of rows) {
        if (row[0]) { // Check if name exists
          const shelter = {
            placeId: `imported-${Date.now()}-${imported}`,
            name: row[0],
            address: row[1] || '',
            phone: row[2] || undefined,
            website: row[3] || undefined,
            googleMapsUrl: row[4] || '',
            rating: row[5] ? parseFloat(row[5]) : undefined,
            reviewCount: row[6] ? parseInt(row[6]) : undefined,
            hasAdoptionForm: row[7] === 'Yes', // adoption form is actually surrender form
            adoptionFormUrl: row[8] || undefined,
            hasFosterForm: row[9] === 'Yes',
            fosterFormUrl: row[10] || undefined
          };
          
          try {
            await database.saveShelter(shelter);
            imported++;
          } catch (error) {
            logger.warn('Failed to import shelter', { 
              name: shelter.name,
              error: error instanceof Error ? error.message : 'Unknown error'
            });
          }
        }
      }
      
      logger.info('Import from Google Sheets completed', { 
        total: rows.length,
        imported,
        range 
      });
      
      await database.logActivity('sheets', `Imported ${imported} shelters from Google Sheets`);
      
      res.status(200).json({ 
        success: true,
        action: 'import',
        count: imported,
        total: rows.length,
        range
      });
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    logger.error('Google Sheets sync failed', { 
      action,
      error: errorMessage 
    });
    res.status(500).json({ 
      error: `Failed to ${action} data: ${errorMessage}` 
    });
  }
}