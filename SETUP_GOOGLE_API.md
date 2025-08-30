# Google API Setup Guide

## Google Places API Setup

The Google Places API requires an API key (not service account credentials). Here's how to set it up:

### Option 1: Create an API Key (Recommended for Places API)

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Select your project (same one as your service account)
3. Navigate to "APIs & Services" > "Credentials"
4. Click "Create Credentials" > "API Key"
5. Enable the following APIs for your project:
   - Places API
   - Geocoding API
   - Maps JavaScript API (optional)
6. Restrict your API key (recommended):
   - Application restrictions: HTTP referrers or IP addresses
   - API restrictions: Select the APIs you enabled
7. Copy the API key and add to `.env`:
   ```
   GOOGLE_PLACES_API_KEY=AIza...your_key_here
   ```

### Option 2: Use Service Account (Limited Support)

Service accounts work well for Google Sheets but have limited support for Places API. 
The code attempts to use service account if no API key is provided, but this may not work for all Places API endpoints.

Your service account file is already configured:
```
GOOGLE_SERVICE_ACCOUNT_KEY_PATH=/home/btafoya/luckyedward-1553651898055-554db233b1d4.json
```

## Google Sheets Setup

Your service account works perfectly for Google Sheets! Just ensure:

1. The service account has access to your spreadsheet
2. Add the Sheet ID to `.env`:
   ```
   GOOGLE_SHEET_ID=your_spreadsheet_id_here
   ```
3. Share your spreadsheet with the service account email (found in your JSON key file)

## Testing Your Setup

1. Check API status:
   ```bash
   curl http://localhost:3004/api/status
   ```

2. Test Google Sheets (if configured):
   - Navigate to http://localhost:3004/sheets
   - Try creating a new spreadsheet

3. Test Places API:
   - Navigate to http://localhost:3004/shelters
   - Try searching for shelters in your area

## Troubleshooting

### Places API Issues
- Ensure Places API is enabled in your Google Cloud Project
- Check API quotas and billing (Places API requires billing enabled)
- Verify API key restrictions aren't blocking requests

### Service Account Issues
- Verify the JSON file path is correct
- Check file permissions (readable by the Node.js process)
- Ensure the service account has necessary permissions

### Common Error Messages

- "Google Places API key not configured": Add `GOOGLE_PLACES_API_KEY` to `.env`
- "Request failed with status code 403": API key invalid or restricted
- "This API project is not authorized": Enable the API in Google Cloud Console
- "You have exceeded your daily request quota": Check billing and quotas