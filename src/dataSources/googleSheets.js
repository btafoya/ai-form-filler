import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { spawn } from 'child_process';

export class GoogleSheetsDataSource {
  constructor({ spreadsheetId, credentialsPath }) {
    this.spreadsheetId = spreadsheetId;
    this.credentialsPath = credentialsPath;
    this.client = null;
    this.transport = null;
    this.defaultSheetStructure = {
      'UserData': [
        ['firstName', 'lastName', 'email', 'phone', 'address', 'city', 'state', 'zipCode', 'country', 'dateOfBirth', 'company', 'jobTitle', 'website']
      ],
      'URLs': [
        ['url', 'status', 'lastProcessed', 'notes']
      ],
      'FormMappings': [
        ['timestamp', 'url', 'fieldName', 'fieldSelector', 'dataKey', 'value']
      ],
      'Shelters': [
        ['name', 'address', 'phone', 'website', 'googleMapsUrl', 'rating', 'reviewCount', 'hasAdoptionForm', 'adoptionFormUrl', 'hasFosterForm', 'fosterFormUrl', 'status', 'discoveredAt', 'location']
      ]
    };
  }

  async connect() {
    if (this.client) return;

    // Spawn the MCP Google Sheets server
    const serverProcess = spawn('npx', [
      '-y',
      '@xing5/mcp-google-sheets'
    ], {
      env: {
        ...process.env,
        GOOGLE_SHEETS_CREDENTIALS: this.credentialsPath
      }
    });

    this.transport = new StdioClientTransport({
      child: serverProcess
    });

    this.client = new Client({
      name: 'ai-form-filler',
      version: '1.0.0'
    }, {
      capabilities: {}
    });

    await this.client.connect(this.transport);
  }

  async getUserData(sheetName = 'UserData', rowNumber = 2) {
    await this.connect();

    try {
      // Read the header row to get field names
      const headerResult = await this.client.callTool({
        name: 'read_sheet',
        arguments: {
          spreadsheetId: this.spreadsheetId,
          range: `${sheetName}!A1:Z1`
        }
      });

      const headers = this.parseSheetData(headerResult.content);
      if (!headers || headers.length === 0) {
        throw new Error('No headers found in sheet');
      }

      // Read the data row
      const dataResult = await this.client.callTool({
        name: 'read_sheet',
        arguments: {
          spreadsheetId: this.spreadsheetId,
          range: `${sheetName}!A${rowNumber}:Z${rowNumber}`
        }
      });

      const dataRow = this.parseSheetData(dataResult.content);
      
      // Map headers to values
      const userData = {};
      headers[0].forEach((header, index) => {
        if (dataRow[0] && dataRow[0][index]) {
          userData[header] = dataRow[0][index];
        }
      });

      return userData;
    } catch (error) {
      console.error('Error reading from Google Sheets:', error);
      // Fallback to demo data
      return this.getDemoData();
    }
  }

  async getUrlList(sheetName = 'URLs') {
    await this.connect();

    try {
      const result = await this.client.callTool({
        name: 'read_sheet',
        arguments: {
          spreadsheetId: this.spreadsheetId,
          range: `${sheetName}!A:D`
        }
      });

      const rows = this.parseSheetData(result.content);
      if (rows.length <= 1) return []; // Skip header row

      // Return URLs with their metadata
      return rows.slice(1).map(row => ({
        url: row[0],
        status: row[1] || 'pending',
        lastProcessed: row[2] || null,
        notes: row[3] || ''
      }));
    } catch (error) {
      console.error('Error reading URL list:', error);
      return [];
    }
  }

  async updateUrlStatus(url, status, notes = '', sheetName = 'URLs') {
    await this.connect();

    try {
      // First, find the row with this URL
      const urls = await this.getUrlList(sheetName);
      const rowIndex = urls.findIndex(u => u.url === url);
      
      if (rowIndex === -1) {
        // URL not found, append it
        await this.client.callTool({
          name: 'append_to_sheet',
          arguments: {
            spreadsheetId: this.spreadsheetId,
            range: `${sheetName}!A:D`,
            values: [[url, status, new Date().toISOString(), notes]]
          }
        });
      } else {
        // Update existing row (rowIndex + 2 because of header and 0-based index)
        const range = `${sheetName}!B${rowIndex + 2}:D${rowIndex + 2}`;
        await this.client.callTool({
          name: 'update_sheet',
          arguments: {
            spreadsheetId: this.spreadsheetId,
            range,
            values: [[status, new Date().toISOString(), notes]]
          }
        });
      }
      return true;
    } catch (error) {
      console.error('Error updating URL status:', error);
      return false;
    }
  }

  async saveFormMapping(url, mappings, sheetName = 'FormMappings') {
    await this.connect();

    try {
      const timestamp = new Date().toISOString();
      const rows = [];
      
      // Save each field mapping as a separate row for better queryability
      for (const [selector, mapping] of Object.entries(mappings)) {
        rows.push([
          timestamp,
          url,
          mapping.fieldName || '',
          selector,
          mapping.dataKey || '',
          mapping.value || ''
        ]);
      }
      
      // Append all rows at once
      if (rows.length > 0) {
        await this.client.callTool({
          name: 'append_to_sheet',
          arguments: {
            spreadsheetId: this.spreadsheetId,
            range: `${sheetName}!A:F`,
            values: rows
          }
        });
      }

      return true;
    } catch (error) {
      console.error('Error saving to Google Sheets:', error);
      return false;
    }
  }

  async createSpreadsheetStructure() {
    await this.connect();

    try {
      console.log('Creating spreadsheet structure...');
      
      for (const [sheetName, headers] of Object.entries(this.defaultSheetStructure)) {
        console.log(`Creating sheet: ${sheetName}`);
        
        // Try to create the sheet
        try {
          await this.client.callTool({
            name: 'create_sheet',
            arguments: {
              spreadsheetId: this.spreadsheetId,
              sheetName
            }
          });
        } catch (error) {
          // Sheet might already exist, continue
          console.log(`Sheet ${sheetName} might already exist, continuing...`);
        }

        // Write headers
        await this.client.callTool({
          name: 'update_sheet',
          arguments: {
            spreadsheetId: this.spreadsheetId,
            range: `${sheetName}!A1:${String.fromCharCode(65 + headers[0].length - 1)}1`,
            values: headers
          }
        });

        // Add sample data for UserData sheet
        if (sheetName === 'UserData') {
          const sampleData = [
            ['John', 'Doe', 'john.doe@example.com', '555-123-4567', '123 Main St', 'San Francisco', 'CA', '94102', 'USA', '1990-01-01', 'Example Corp', 'Software Engineer', 'https://example.com']
          ];
          
          await this.client.callTool({
            name: 'update_sheet',
            arguments: {
              spreadsheetId: this.spreadsheetId,
              range: `${sheetName}!A2:M2`,
              values: sampleData
            }
          });
        }

        // Add sample URLs for URLs sheet
        if (sheetName === 'URLs') {
          const sampleUrls = [
            ['https://example.com/contact', 'pending', '', 'Sample contact form'],
            ['https://example.com/register', 'pending', '', 'Sample registration form']
          ];
          
          await this.client.callTool({
            name: 'append_to_sheet',
            arguments: {
              spreadsheetId: this.spreadsheetId,
              range: `${sheetName}!A2:D`,
              values: sampleUrls
            }
          });
        }
      }

      console.log('✅ Spreadsheet structure created successfully!');
      return true;
    } catch (error) {
      console.error('Error creating spreadsheet structure:', error);
      return false;
    }
  }

  async getFormMapping(url, sheetName = 'FormMappings') {
    await this.connect();

    try {
      // Read all mappings
      const result = await this.client.callTool({
        name: 'read_sheet',
        arguments: {
          spreadsheetId: this.spreadsheetId,
          range: `${sheetName}!A:C`
        }
      });

      const rows = this.parseSheetData(result.content);
      
      // Find the most recent mapping for this URL
      for (let i = rows.length - 1; i >= 0; i--) {
        const row = rows[i];
        if (row[1] === url) {
          return JSON.parse(row[2]);
        }
      }

      return null;
    } catch (error) {
      console.error('Error reading mappings from Google Sheets:', error);
      return null;
    }
  }

  parseSheetData(content) {
    try {
      // Parse the JSON response from the MCP server
      if (typeof content === 'string') {
        const parsed = JSON.parse(content);
        return parsed.values || [];
      }
      return content.values || [];
    } catch (error) {
      console.error('Error parsing sheet data:', error);
      return [];
    }
  }

  getDemoData() {
    // Fallback demo data for testing
    return {
      firstName: 'John',
      lastName: 'Doe',
      email: 'john.doe@example.com',
      phone: '555-123-4567',
      address: '123 Main St',
      city: 'San Francisco',
      state: 'CA',
      zipCode: '94102',
      country: 'USA',
      dateOfBirth: '1990-01-01',
      ssn: '123-45-6789',
      company: 'Example Corp',
      jobTitle: 'Software Engineer',
      website: 'https://example.com',
      linkedin: 'https://linkedin.com/in/johndoe',
      github: 'https://github.com/johndoe'
    };
  }

  async saveShelters(shelters, sheetName = 'Shelters') {
    await this.connect();

    try {
      // Prepare shelter data rows
      const rows = shelters.map(shelter => [
        shelter.name,
        shelter.address,
        shelter.phone || '',
        shelter.website || '',
        shelter.googleMapsUrl || '',
        shelter.rating || '',
        shelter.reviewCount || 0,
        shelter.hasAdoptionForm || 'No',
        shelter.adoptionFormUrl || '',
        shelter.hasFosterForm || 'No',
        shelter.fosterFormUrl || '',
        shelter.status || 'discovered',
        shelter.discoveredAt || new Date().toISOString(),
        shelter.location || ''
      ]);

      if (rows.length > 0) {
        await this.client.callTool({
          name: 'append_to_sheet',
          arguments: {
            spreadsheetId: this.spreadsheetId,
            range: `${sheetName}!A:N`,
            values: rows
          }
        });
      }

      // Also add adoption form URLs to the URLs sheet
      const formUrls = [];
      for (const shelter of shelters) {
        if (shelter.adoptionFormUrl) {
          formUrls.push([
            shelter.adoptionFormUrl,
            'pending',
            '',
            `Adoption form - ${shelter.name}`
          ]);
        }
        if (shelter.fosterFormUrl) {
          formUrls.push([
            shelter.fosterFormUrl,
            'pending',
            '',
            `Foster form - ${shelter.name}`
          ]);
        }
      }

      if (formUrls.length > 0) {
        await this.client.callTool({
          name: 'append_to_sheet',
          arguments: {
            spreadsheetId: this.spreadsheetId,
            range: `URLs!A:D`,
            values: formUrls
          }
        });
      }

      return true;
    } catch (error) {
      console.error('Error saving shelters:', error);
      return false;
    }
  }

  async getShelters(sheetName = 'Shelters') {
    await this.connect();

    try {
      const result = await this.client.callTool({
        name: 'read_sheet',
        arguments: {
          spreadsheetId: this.spreadsheetId,
          range: `${sheetName}!A:N`
        }
      });

      const rows = this.parseSheetData(result.content);
      if (rows.length <= 1) return []; // Skip header row

      return rows.slice(1).map(row => ({
        name: row[0],
        address: row[1],
        phone: row[2],
        website: row[3],
        googleMapsUrl: row[4],
        rating: row[5],
        reviewCount: row[6],
        hasAdoptionForm: row[7] === 'Yes',
        adoptionFormUrl: row[8],
        hasFosterForm: row[9] === 'Yes',
        fosterFormUrl: row[10],
        status: row[11],
        discoveredAt: row[12],
        location: row[13]
      }));
    } catch (error) {
      console.error('Error reading shelters:', error);
      return [];
    }
  }

  async disconnect() {
    if (this.client) {
      await this.client.close();
      this.client = null;
    }
    if (this.transport) {
      await this.transport.close();
      this.transport = null;
    }
  }
}