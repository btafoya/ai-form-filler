# AI Form Filler with Animal Shelter Discovery

An intelligent form automation tool that discovers local animal shelters and rescues, then automatically fills their adoption and foster application forms using data from Google Sheets.

## 🎯 Features

- **🔍 Shelter Discovery**: Find animal shelters and rescues near any location using Google Places API
- **📝 Form Automation**: Automatically fill adoption, foster, and volunteer application forms
- **📊 Google Sheets Integration**: Manage user data and discovered shelters in spreadsheets
- **🤖 Smart Field Mapping**: Deterministic rules with AI fallback for ambiguous fields
- **💾 Schema Caching**: Learn form structures for faster subsequent fills
- **🔄 Batch Processing**: Process multiple shelter forms automatically
- **🌐 Form Discovery**: Automatically find adoption forms on shelter websites

## 🚀 Quick Start

### 1. Installation

```bash
# Clone the repository
git clone https://github.com/yourusername/ai-form-filler.git
cd ai-form-filler

# Install dependencies
npm install
```

### 2. Configuration

Create a `.env` file:

```env
# Google Sheets Configuration
GOOGLE_SHEET_ID=your_spreadsheet_id_here

# Google Places API Configuration
GOOGLE_PLACES_API_KEY=your_google_places_api_key_here

# Optional Settings
HEADLESS=true
```

### 3. Google API Setup

#### Google Sheets API:
1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Enable Google Sheets API
3. Create a Service Account
4. Download credentials as `credentials/google-sheets-credentials.json`

#### Google Places API:
1. Enable Places API in Google Cloud Console
2. Create an API key
3. Add to `.env` file

### 4. Initialize Spreadsheet

```bash
# Create the required sheet structure
npm start -- --create-sheets --sheet YOUR_SHEET_ID
```

This creates four sheets:
- **UserData**: Your information for form filling
- **URLs**: Forms to process
- **FormMappings**: Saved field mappings
- **Shelters**: Discovered animal shelters

## 📍 Discovering Animal Shelters

### Search for Local Shelters

```bash
# Search near Miami, FL
npm start -- --search-shelters "Miami, FL"

# Search with custom radius (30km)
npm start -- --search-shelters "33101" --radius 30000

# Search and discover adoption forms
npm start -- --search-shelters "Miami, FL" --discover-forms
```

The tool searches for:
- Animal shelters
- Dog rescues
- Pet adoption centers
- Humane societies
- SPCAs
- Animal sanctuaries

Results are automatically saved to your Google Sheet with:
- Contact information
- Websites
- Google Maps links
- Ratings and reviews
- Discovered adoption/foster form URLs

## 🤖 Filling Forms

### Single Form

```bash
# Fill a specific form
npm start -- --url https://catahoula.rescueme.org/florida

# Use specific user data row
npm start -- --url https://example.com/adopt --row 3
```

### Batch Processing

```bash
# Process all pending URLs from sheet
npm start -- --batch

# Process in visible browser (for debugging)
npm start -- --batch --headless false
```

## 📋 Workflow Example

### Complete Shelter Discovery and Application Workflow

1. **Setup**
   ```bash
   npm start -- --create-sheets --sheet YOUR_SHEET_ID
   ```

2. **Add Your Information**
   - Open your Google Sheet
   - Fill in the UserData sheet with your details

3. **Find Shelters**
   ```bash
   npm start -- --search-shelters "Your City, State" --discover-forms
   ```

4. **Review Shelters**
   - Check the Shelters sheet for discovered organizations
   - Form URLs are automatically added to the URLs sheet

5. **Fill Applications**
   ```bash
   npm start -- --batch
   ```

6. **Monitor Progress**
   - Check URLs sheet for status updates
   - Review FormMappings sheet for saved field mappings

## 🏗️ Architecture

The system follows a 6-phase approach:

1. **Discover**: Find shelters via Google Places or read URLs from sheet
2. **Map**: Match form fields to your data using smart rules
3. **Fill & Validate**: Complete form fields with validation
4. **Submit & Verify**: Submit forms and confirm success
5. **Cache Schema**: Store mappings for faster refills
6. **Save Results**: Update sheets with mappings and status

## 📊 Google Sheets Structure

### UserData Sheet
| firstName | lastName | email | phone | address | city | state | zipCode | ... |
|-----------|----------|-------|-------|---------|------|-------|---------|-----|

### URLs Sheet
| url | status | lastProcessed | notes |
|-----|--------|---------------|-------|

### Shelters Sheet
| name | address | phone | website | rating | hasAdoptionForm | adoptionFormUrl | ... |
|------|---------|-------|---------|--------|-----------------|-----------------|-----|

### FormMappings Sheet
| timestamp | url | fieldName | fieldSelector | dataKey | value |
|-----------|-----|-----------|---------------|---------|-------|

## 🛠️ Advanced Features

### Clear Cache
```bash
npm start -- --clear-cache
```

### View Statistics
```bash
npm start -- --stats
```

### Custom Search Radius
```bash
# Search within 100km
npm start -- --search-shelters "Austin, TX" --radius 100000
```

## 🔧 Troubleshooting

### Google Sheets Issues
- Verify service account has access to spreadsheet
- Check credentials file exists and is valid
- Ensure Sheets API is enabled

### Google Places Issues
- Verify API key is valid
- Check Places API is enabled
- Ensure billing is set up (required for Places API)

### Form Filling Issues
- Run with `--headless false` to watch the browser
- Check cache with `--stats`
- Clear cache if mappings are incorrect

## 📝 License

MIT

## 🤝 Contributing

Contributions welcome! Please feel free to submit a Pull Request.

## 🐕 About

Built to help streamline the pet adoption process by automating repetitive form filling, allowing volunteers and adopters to focus on what matters most - finding homes for animals in need.