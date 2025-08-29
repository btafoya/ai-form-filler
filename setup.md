# AI Form Filler Setup Guide

## Prerequisites

1. Node.js 18+ installed
2. Google Cloud account with Sheets API enabled
3. A Google Sheet with user data

## Installation

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Set up Google Sheets credentials:**
   
   a. Go to [Google Cloud Console](https://console.cloud.google.com/)
   b. Create a new project or select existing
   c. Enable Google Sheets API
   d. Create credentials (Service Account)
   e. Download the JSON credentials file
   f. Save as `credentials/google-sheets-credentials.json`

3. **Configure environment:**
   ```bash
   cp .env.example .env
   ```
   Edit `.env` and add your Google Sheet ID

4. **Prepare your Google Sheet:**
   
   Create a sheet with the following structure:
   
   **Sheet: UserData**
   | firstName | lastName | email | phone | address | city | state | zipCode | ... |
   |-----------|----------|-------|-------|---------|------|-------|---------|-----|
   | John | Doe | john@example.com | 555-1234 | 123 Main St | San Francisco | CA | 94102 | ... |
   
   **Sheet: FormMappings** (auto-created)
   | timestamp | url | mappings |
   |-----------|-----|----------|
   | (auto) | (auto) | (auto) |

## Quick Start

1. **Create the Google Sheets structure:**
   ```bash
   npm start -- --create-sheets --sheet YOUR_SHEET_ID
   ```
   This creates three sheets: UserData, URLs, and FormMappings

2. **Add your data to the spreadsheet:**
   - Fill in the UserData sheet with your information
   - Add form URLs to the URLs sheet

3. **Process forms:**
   ```bash
   # Single form
   npm start -- https://example.com/form
   
   # All forms from URLs sheet
   npm start -- --batch
   ```

## Usage

### Basic Usage

```javascript
import { FormFiller, GoogleSheetsDataSource, SchemaCache } from './src/index.js';

const dataSource = new GoogleSheetsDataSource({
  spreadsheetId: 'your-sheet-id',
  credentialsPath: './credentials/google-sheets-credentials.json'
});

const schemaCache = new SchemaCache('./cache/schemas.json');

const formFiller = new FormFiller({
  dataSource,
  schemaCache,
  headless: false // Set to true for background operation
});

// Fill a form
const result = await formFiller.fillForm('https://example.com/form');
console.log(result);
```

### Command Line Usage

```bash
# Create spreadsheet structure
npm start -- --create-sheets --sheet YOUR_SHEET_ID

# Process single form
npm start -- --url https://example.com/form

# Process all URLs from sheet (batch mode)
npm start -- --batch --sheet YOUR_SHEET_ID

# Process with specific user data row
npm start -- --url https://example.com/form --row 3

# Run in visible browser mode (for debugging)
npm start -- --url https://example.com/form --headless false

# View cache statistics
npm start -- --stats

# Clear cache before running
npm start -- --clear-cache --batch

# Development mode with file watching
npm run dev
```

### Batch Processing Workflow

1. **Setup**: Create sheets with `--create-sheets`
2. **Data Entry**: 
   - Add user data rows to UserData sheet
   - Add form URLs to URLs sheet
3. **Execute**: Run `--batch` to process all pending URLs
4. **Monitor**: Check URLs sheet for status updates
5. **Review**: Check FormMappings sheet for saved field mappings

## MCP Server Integration

The project uses the `@xing5/mcp-google-sheets` MCP server for Google Sheets integration. The MCP server is automatically spawned when needed and provides:

- Read/write access to Google Sheets
- Structured data management
- Form mapping persistence
- Multi-user data support

## Architecture

Following the 6-phase approach from CLAUDE.md:

1. **Phase 1 - Discover**: 
   - Read URL list from Google Sheets (batch mode)
   - Crawl DOM for form fields and metadata
   
2. **Phase 2 - Map**: 
   - Deterministic field matching using rules
   - AI fallback for ambiguous fields
   - Integration with Google Sheets data
   
3. **Phase 3 - Fill & Validate**: 
   - Fill form fields with appropriate values
   - Handle different input types
   - Client-side validation
   
4. **Phase 4 - Submit & Verify**: 
   - Submit form
   - Wait for navigation/completion
   - Verify success indicators
   
5. **Phase 5 - Cache Schema**: 
   - Store field mappings locally
   - Enable fast refills
   
6. **Phase 6 - Save to Sheets**: 
   - Save field mappings to FormMappings sheet
   - Update URL status in URLs sheet
   - Maintain audit trail

## Troubleshooting

### Google Sheets Connection Issues

1. Verify credentials file exists and is valid
2. Check that Sheets API is enabled in Google Cloud Console
3. Ensure service account has access to your spreadsheet

### Form Filling Issues

1. Set `headless: false` to watch the browser
2. Check browser console for JavaScript errors
3. Review field mappings in cache/schemas.json

### MCP Server Issues

1. Check that npx can download and run the MCP server
2. Verify Node.js version is 18+
3. Check logs for connection errors

## Advanced Configuration

### Custom Field Mappings

Edit `src/fieldMapper.js` to add custom mapping rules:

```javascript
this.mappingRules.exact['customField'] = ['custom_field', 'customfield'];
```

### AI Integration (Future)

The `FormAnalyzer` class is prepared for AI integration. Add your preferred AI service in `src/formAnalyzer.js`.

## Security Notes

- Never commit credentials to version control
- Use environment variables for sensitive data
- Consider encrypting cached schemas if they contain PII
- Review form submissions in non-headless mode before automation