import { FormFiller } from './formFiller.js';
import { GoogleSheetsDataSource } from './dataSources/googleSheets.js';
import { SchemaCache } from './schemaCache.js';
import dotenv from 'dotenv';

dotenv.config();

async function main() {
  try {
    // Initialize data source (Google Sheets via MCP)
    const dataSource = new GoogleSheetsDataSource({
      spreadsheetId: process.env.GOOGLE_SHEET_ID,
      credentialsPath: './credentials/google-sheets-credentials.json'
    });

    // Initialize schema cache for storing form mappings
    const schemaCache = new SchemaCache('./cache/schemas.json');

    // Initialize form filler
    const formFiller = new FormFiller({
      dataSource,
      schemaCache,
      headless: process.env.HEADLESS !== 'false'
    });

    // Example usage
    const url = process.env.TARGET_URL || 'https://example.com/form';
    const result = await formFiller.fillForm(url);
    
    console.log('Form filling result:', result);
  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  }
}

// Run if this is the main module
if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}

export { FormFiller, GoogleSheetsDataSource, SchemaCache };