#!/usr/bin/env node

import { FormFiller } from './formFiller.js';
import { GoogleSheetsDataSource } from './dataSources/googleSheets.js';
import { SchemaCache } from './schemaCache.js';
import { PlacesSearch } from './services/placesSearch.js';
import dotenv from 'dotenv';
import { parseArgs } from 'util';

dotenv.config();

const options = {
  url: {
    type: 'string',
    short: 'u',
    description: 'URL of the form to fill'
  },
  sheet: {
    type: 'string',
    short: 's',
    description: 'Google Sheet ID'
  },
  row: {
    type: 'string',
    short: 'r',
    default: '2',
    description: 'Row number in the sheet to use for data'
  },
  batch: {
    type: 'boolean',
    short: 'b',
    description: 'Process all URLs from the URLs sheet'
  },
  'create-sheets': {
    type: 'boolean',
    description: 'Create the required sheet structure in your Google Spreadsheet'
  },
  'search-shelters': {
    type: 'string',
    description: 'Search for animal shelters near a location (e.g., "Miami, FL" or "33101")'
  },
  'discover-forms': {
    type: 'boolean',
    description: 'Discover adoption forms on shelter websites'
  },
  radius: {
    type: 'string',
    default: '50000',
    description: 'Search radius in meters (default: 50km)'
  },
  headless: {
    type: 'boolean',
    short: 'h',
    default: true,
    description: 'Run browser in headless mode'
  },
  'clear-cache': {
    type: 'boolean',
    description: 'Clear the schema cache before running'
  },
  stats: {
    type: 'boolean',
    description: 'Show cache statistics'
  },
  help: {
    type: 'boolean',
    description: 'Show this help message'
  }
};

async function main() {
  let args;
  
  try {
    args = parseArgs({ options, allowPositionals: true });
  } catch (error) {
    console.error('Error parsing arguments:', error.message);
    showHelp();
    process.exit(1);
  }

  if (args.values.help) {
    showHelp();
    process.exit(0);
  }

  const schemaCache = new SchemaCache('./cache/schemas.json');

  if (args.values.stats) {
    const stats = await schemaCache.getStats();
    console.log('\n📊 Cache Statistics:');
    console.log(`  Total entries: ${stats.totalEntries}`);
    console.log(`  Sites cached: ${stats.sites.join(', ') || 'None'}`);
    if (stats.oldestEntry) {
      console.log(`  Oldest entry: ${new Date(stats.oldestEntry.timestamp).toLocaleDateString()}`);
    }
    if (stats.newestEntry) {
      console.log(`  Newest entry: ${new Date(stats.newestEntry.timestamp).toLocaleDateString()}`);
    }
    process.exit(0);
  }

  if (args.values['clear-cache']) {
    await schemaCache.clear();
    console.log('✅ Cache cleared');
  }

  const sheetId = args.values.sheet || process.env.GOOGLE_SHEET_ID;

  if (!sheetId) {
    console.error('❌ Error: No Google Sheet ID provided');
    console.log('Use --sheet <id> or set GOOGLE_SHEET_ID in .env');
    showHelp();
    process.exit(1);
  }

  // Handle sheet creation
  if (args.values['create-sheets']) {
    console.log('\n📊 Creating Google Sheets structure...');
    console.log('─'.repeat(50));
    
    const dataSource = new GoogleSheetsDataSource({
      spreadsheetId: sheetId,
      credentialsPath: './credentials/google-sheets-credentials.json'
    });

    const success = await dataSource.createSpreadsheetStructure();
    
    if (success) {
      console.log('\n✅ Sheets created successfully!');
      console.log('\nYour spreadsheet now contains:');
      console.log('  • UserData sheet - Store user information');
      console.log('  • URLs sheet - List of forms to process');
      console.log('  • FormMappings sheet - Saved field mappings');
      console.log('  • Shelters sheet - Discovered animal shelters');
      console.log('\nNext steps:');
      console.log('  1. Add your data to the UserData sheet');
      console.log('  2. Search for shelters with --search-shelters');
      console.log('  3. Run with --batch to process all URLs');
    } else {
      console.error('❌ Failed to create sheets structure');
    }
    
    await dataSource.disconnect();
    process.exit(success ? 0 : 1);
  }

  // Handle shelter search
  if (args.values['search-shelters']) {
    const location = args.values['search-shelters'];
    const radius = parseInt(args.values.radius || '50000');
    const discoverForms = args.values['discover-forms'];
    
    console.log('\n🔍 Searching for Animal Shelters');
    console.log('─'.repeat(50));
    console.log(`📍 Location: ${location}`);
    console.log(`📏 Radius: ${radius / 1000}km`);
    console.log(`🔗 Discover forms: ${discoverForms ? 'Yes' : 'No'}`);
    console.log('─'.repeat(50));
    
    const apiKey = process.env.GOOGLE_PLACES_API_KEY;
    if (!apiKey) {
      console.error('❌ Error: GOOGLE_PLACES_API_KEY not found in .env');
      console.log('Please add your Google Places API key to the .env file');
      process.exit(1);
    }
    
    try {
      const placesSearch = new PlacesSearch(apiKey);
      
      console.log('\n⏳ Searching for shelters...');
      let shelters = await placesSearch.searchNearby(location, radius);
      
      console.log(`\n✅ Found ${shelters.length} shelters`);
      
      if (discoverForms && shelters.length > 0) {
        console.log('\n🔍 Discovering adoption forms...');
        shelters = await placesSearch.findAdoptionForms(shelters);
        
        const withForms = shelters.filter(s => s.hasAdoptionForm || s.hasFosterForm);
        console.log(`✅ Found ${withForms.length} shelters with forms`);
      }
      
      // Save to Google Sheets
      if (shelters.length > 0) {
        const dataSource = new GoogleSheetsDataSource({
          spreadsheetId: sheetId,
          credentialsPath: './credentials/google-sheets-credentials.json'
        });
        
        console.log('\n💾 Saving to Google Sheets...');
        const formatted = placesSearch.formatForSpreadsheet(shelters);
        const saved = await dataSource.saveShelters(formatted);
        
        if (saved) {
          console.log('✅ Shelters saved to Shelters sheet');
          
          const withForms = shelters.filter(s => s.adoptionFormUrl || s.fosterFormUrl);
          if (withForms.length > 0) {
            console.log(`✅ Added ${withForms.length} form URLs to URLs sheet`);
          }
        }
        
        await dataSource.disconnect();
      }
      
      // Display summary
      console.log('\n' + '═'.repeat(50));
      console.log('📊 Search Summary');
      console.log('─'.repeat(50));
      
      for (const shelter of shelters.slice(0, 10)) {
        console.log(`\n📍 ${shelter.name}`);
        console.log(`   Address: ${shelter.address}`);
        if (shelter.phone) console.log(`   Phone: ${shelter.phone}`);
        if (shelter.website) console.log(`   Website: ${shelter.website}`);
        if (shelter.rating) console.log(`   Rating: ${shelter.rating} ⭐ (${shelter.userRatingsTotal} reviews)`);
        if (shelter.hasAdoptionForm) console.log(`   ✅ Adoption form: ${shelter.adoptionFormUrl}`);
        if (shelter.hasFosterForm) console.log(`   ✅ Foster form: ${shelter.fosterFormUrl}`);
      }
      
      if (shelters.length > 10) {
        console.log(`\n... and ${shelters.length - 10} more shelters`);
      }
      
      console.log('\n✅ Search complete! Check your Google Sheet for full results');
      process.exit(0);
      
    } catch (error) {
      console.error('❌ Search error:', error.message);
      process.exit(1);
    }
  }

  // Determine URLs to process
  let urlsToProcess = [];
  
  if (args.values.batch) {
    // Batch mode - process all URLs from sheet
    console.log('\n📋 Batch mode: Reading URLs from Google Sheet...');
    
    const dataSource = new GoogleSheetsDataSource({
      spreadsheetId: sheetId,
      credentialsPath: './credentials/google-sheets-credentials.json'
    });
    
    const urlList = await dataSource.getUrlList();
    urlsToProcess = urlList.filter(u => u.status !== 'completed');
    
    if (urlsToProcess.length === 0) {
      console.log('✅ All URLs have been processed!');
      await dataSource.disconnect();
      process.exit(0);
    }
    
    console.log(`Found ${urlsToProcess.length} pending URLs to process`);
    await dataSource.disconnect();
  } else {
    // Single URL mode
    const url = args.values.url || process.env.TARGET_URL || args.positionals[0];
    
    if (!url) {
      console.error('❌ Error: No URL provided');
      console.log('Use --url <url> or --batch to process URLs from sheet');
      showHelp();
      process.exit(1);
    }
    
    urlsToProcess = [{ url, status: 'pending' }];
  }

  console.log('\n🚀 AI Form Filler');
  console.log('─'.repeat(50));
  console.log(`📊 Sheet ID: ${sheetId}`);
  console.log(`📍 Data Row: ${args.values.row}`);
  console.log(`👁️  Headless: ${args.values.headless}`);
  console.log(`📝 URLs to process: ${urlsToProcess.length}`);
  console.log('─'.repeat(50));

  try {
    const dataSource = new GoogleSheetsDataSource({
      spreadsheetId: sheetId,
      credentialsPath: './credentials/google-sheets-credentials.json'
    });

    const formFiller = new FormFiller({
      dataSource,
      schemaCache,
      headless: args.values.headless
    });

    console.log('\n⏳ Starting form fill process...\n');
    
    let successCount = 0;
    let failureCount = 0;
    
    // Process each URL
    for (const urlInfo of urlsToProcess) {
      const { url } = urlInfo;
      console.log(`\n📄 Processing: ${url}`);
      console.log('─'.repeat(40));
      
      try {
        // Update status to processing
        if (args.values.batch) {
          await dataSource.updateUrlStatus(url, 'processing');
        }
        
        const result = await formFiller.fillForm(url);

        if (result.success) {
          console.log('✅ Form filled successfully!');
          console.log(`  Fields filled: ${result.fieldsFilled}`);
          if (result.submitResult?.submitted) {
            console.log(`  Form submitted: Yes`);
            if (result.submitResult.newUrl !== url) {
              console.log(`  Redirected to: ${result.submitResult.newUrl}`);
            }
          }
          successCount++;
          
          // Status already updated in formFiller.js Phase 6
        } else {
          console.error('❌ Form filling failed:', result.error);
          failureCount++;
          
          if (args.values.batch) {
            await dataSource.updateUrlStatus(url, 'failed', result.error);
          }
        }
        
      } catch (error) {
        console.error('❌ Unexpected error:', error.message);
        failureCount++;
        
        if (args.values.batch) {
          await dataSource.updateUrlStatus(url, 'error', error.message);
        }
      }
      
      // Add delay between forms to avoid rate limiting
      if (urlsToProcess.length > 1 && urlsToProcess.indexOf(urlInfo) < urlsToProcess.length - 1) {
        console.log('\n⏳ Waiting 2 seconds before next form...');
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
    }
    
    // Summary
    console.log('\n' + '═'.repeat(50));
    console.log('📊 Processing Complete!');
    console.log(`  ✅ Successful: ${successCount}`);
    console.log(`  ❌ Failed: ${failureCount}`);
    console.log(`  📝 Total: ${urlsToProcess.length}`);
    
    // Cleanup
    await dataSource.disconnect();
    
    process.exit(failureCount > 0 ? 1 : 0);
    
  } catch (error) {
    console.error('❌ Unexpected error:', error);
    process.exit(1);
  }
}

function showHelp() {
  console.log(`
AI Form Filler - Automated form filling with Google Sheets integration

Usage: npm start -- [options] [url]

Options:
  -u, --url <url>        URL of the form to fill (single mode)
  -b, --batch            Process all URLs from the URLs sheet
  -s, --sheet <id>       Google Sheet ID containing user data
  -r, --row <number>     Row number to use for data (default: 2)
  -h, --headless         Run browser in headless mode (default: true)
  --create-sheets        Create required sheet structure in Google Spreadsheet
  --search-shelters <location>  Search for animal shelters near location
  --discover-forms       Discover adoption forms on shelter websites
  --radius <meters>      Search radius in meters (default: 50000)
  --clear-cache          Clear the schema cache before running
  --stats                Show cache statistics
  --help                 Show this help message

Examples:
  # Create sheet structure
  npm start -- --create-sheets --sheet 1ABC...
  
  # Search for shelters near Miami
  npm start -- --search-shelters "Miami, FL" --sheet 1ABC...
  npm start -- --search-shelters "33101" --radius 30000 --discover-forms
  
  # Fill single form
  npm start -- https://example.com/form
  npm start -- --url https://example.com/form --sheet 1ABC... --row 3
  
  # Batch process all URLs from sheet
  npm start -- --batch --sheet 1ABC...
  
  # Show statistics
  npm start -- --stats
  
  # Clear cache and run
  npm start -- --clear-cache --url https://example.com/form

Environment Variables:
  GOOGLE_SHEET_ID        Default Google Sheet ID
  TARGET_URL             Default form URL (single mode)
  HEADLESS               Default headless mode (true/false)

Sheet Structure:
  UserData:       Contains user information for form filling
  URLs:           List of form URLs to process (batch mode)
  FormMappings:   Automatically saved field mappings
`);
}

// Run the CLI
main().catch(console.error);