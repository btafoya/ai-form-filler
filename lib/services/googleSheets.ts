import { google } from 'googleapis';
import path from 'path';

class GoogleSheetsService {
  private sheets: any;
  private auth: any;
  private initialized: boolean = false;

  constructor() {
    // Don't initialize in constructor - will be called in each method
  }

  private async ensureInitialized() {
    if (!this.initialized) {
      await this.initializeAuth();
      this.initialized = true;
    }
  }

  private async initializeAuth() {
    try {
      const keyFilePath = process.env.GOOGLE_SERVICE_ACCOUNT_KEY_PATH;
      if (!keyFilePath) {
        throw new Error('Google service account key path not configured');
      }

      const absolutePath = path.isAbsolute(keyFilePath) 
        ? keyFilePath 
        : path.join(process.cwd(), keyFilePath);

      const auth = new google.auth.GoogleAuth({
        keyFile: absolutePath,
        scopes: ['https://www.googleapis.com/auth/spreadsheets']
      });

      this.auth = await auth.getClient();
      this.sheets = google.sheets({ version: 'v4', auth: this.auth });
    } catch (error) {
      console.error('Failed to initialize Google Sheets auth:', error);
      throw error;
    }
  }

  async createSpreadsheet(title: string): Promise<string> {
    await this.ensureInitialized();
    try {
      const response = await this.sheets.spreadsheets.create({
        requestBody: {
          properties: { title },
          sheets: [
            { properties: { title: 'URLs' } },
            { properties: { title: 'Shelters' } },
            { properties: { title: 'Form Data' } },
            { properties: { title: 'Field Mappings' } },
            { properties: { title: 'Results' } }
          ]
        }
      });

      return response.data.spreadsheetId;
    } catch (error) {
      console.error('Failed to create spreadsheet:', error);
      throw error;
    }
  }

  async getURLs(spreadsheetId: string, range: string = 'URLs!A:A'): Promise<string[]> {
    await this.ensureInitialized();
    try {
      const response = await this.sheets.spreadsheets.values.get({
        spreadsheetId,
        range
      });

      const rows = response.data.values || [];
      return rows.flat().filter((url: string) => url && url.trim());
    } catch (error) {
      console.error('Failed to get URLs from sheet:', error);
      throw error;
    }
  }

  async getFormData(spreadsheetId: string, range: string = 'Form Data!A:B'): Promise<Record<string, string>> {
    await this.ensureInitialized();
    try {
      const response = await this.sheets.spreadsheets.values.get({
        spreadsheetId,
        range
      });

      const rows = response.data.values || [];
      const formData: Record<string, string> = {};

      for (const row of rows) {
        if (row.length >= 2) {
          formData[row[0]] = row[1];
        }
      }

      return formData;
    } catch (error) {
      console.error('Failed to get form data from sheet:', error);
      throw error;
    }
  }

  async appendResults(spreadsheetId: string, results: any[]): Promise<void> {
    await this.ensureInitialized();
    try {
      const values = results.map(result => [
        new Date().toISOString(),
        result.url,
        result.success ? 'Success' : 'Failed',
        result.fieldsFilled || 0,
        result.error || ''
      ]);

      await this.sheets.spreadsheets.values.append({
        spreadsheetId,
        range: 'Results!A:E',
        valueInputOption: 'USER_ENTERED',
        requestBody: { values }
      });
    } catch (error) {
      console.error('Failed to append results to sheet:', error);
      throw error;
    }
  }

  async saveShelters(spreadsheetId: string, shelters: any[][]): Promise<void> {
    await this.ensureInitialized();
    try {
      await this.sheets.spreadsheets.values.update({
        spreadsheetId,
        range: 'Shelters!A1',
        valueInputOption: 'USER_ENTERED',
        requestBody: { values: shelters }
      });
    } catch (error) {
      console.error('Failed to save shelters to sheet:', error);
      throw error;
    }
  }

  async saveFieldMappings(spreadsheetId: string, url: string, mappings: Record<string, string>): Promise<void> {
    await this.ensureInitialized();
    try {
      const values = Object.entries(mappings).map(([selector, dataKey]) => [
        url,
        selector,
        dataKey,
        new Date().toISOString()
      ]);

      await this.sheets.spreadsheets.values.append({
        spreadsheetId,
        range: 'Field Mappings!A:D',
        valueInputOption: 'USER_ENTERED',
        requestBody: { values }
      });
    } catch (error) {
      console.error('Failed to save field mappings to sheet:', error);
      throw error;
    }
  }

  async getSpreadsheetMetadata(spreadsheetId: string): Promise<any> {
    await this.ensureInitialized();
    try {
      const response = await this.sheets.spreadsheets.get({
        spreadsheetId
      });
      return response.data;
    } catch (error) {
      console.error('Failed to get spreadsheet metadata:', error);
      throw error;
    }
  }

  async getValues(spreadsheetId: string, range: string): Promise<any[]> {
    await this.ensureInitialized();
    try {
      const response = await this.sheets.spreadsheets.values.get({
        spreadsheetId,
        range
      });
      return response.data.values || [];
    } catch (error) {
      console.error('Failed to get values from sheet:', error);
      throw error;
    }
  }

  async updateSheet(spreadsheetId: string, range: string, values: any[][]): Promise<void> {
    await this.ensureInitialized();
    try {
      await this.sheets.spreadsheets.values.update({
        spreadsheetId,
        range,
        valueInputOption: 'USER_ENTERED',
        requestBody: { values }
      });
    } catch (error) {
      console.error('Failed to update sheet:', error);
      throw error;
    }
  }

  async appendToSheet(spreadsheetId: string, range: string, values: any[][]): Promise<void> {
    await this.ensureInitialized();
    try {
      await this.sheets.spreadsheets.values.append({
        spreadsheetId,
        range,
        valueInputOption: 'USER_ENTERED',
        insertDataOption: 'INSERT_ROWS',
        requestBody: { values }
      });
    } catch (error) {
      console.error('Failed to append to sheet:', error);
      throw error;
    }
  }
}

export default GoogleSheetsService;