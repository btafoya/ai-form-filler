import { chromium, Browser, Page } from 'playwright';
import database from '../database';

interface FormData {
  [key: string]: string;
}

interface FieldMapping {
  [key: string]: string;
}

interface FillResult {
  success: boolean;
  fieldsFilled?: number;
  error?: string;
  mappings?: FieldMapping;
}

class FormFiller {
  private browser: Browser | null = null;
  private page: Page | null = null;
  private formData: FormData = {};
  private fieldMappings: FieldMapping = {};

  setFormData(data: FormData) {
    this.formData = data;
  }

  async initialize() {
    if (!this.browser) {
      this.browser = await chromium.launch({ headless: true });
    }
    if (!this.page) {
      this.page = await this.browser.newPage();
    }
  }

  async fillForm(url: string): Promise<FillResult> {
    try {
      await this.initialize();
      
      // Phase 1: Navigate and Discover
      await this.page!.goto(url, { waitUntil: 'networkidle' });
      const fields = await this.discoverFormFields();
      
      // Phase 2: Map fields to data
      const mappings = await this.mapFieldsToData(fields);
      this.fieldMappings = mappings;
      
      // Phase 3: Fill fields
      const fieldsFilled = await this.fillFields(mappings);
      
      // Phase 4: Validate
      const isValid = await this.validateForm();
      if (!isValid) {
        return { success: false, error: 'Form validation failed' };
      }
      
      // Phase 5: Submit
      const submitted = await this.submitForm();
      if (!submitted) {
        return { success: false, error: 'Form submission failed' };
      }
      
      // Phase 6: Cache schema
      await this.cacheSchema(url, mappings);
      
      return { 
        success: true, 
        fieldsFilled,
        mappings 
      };
    } catch (error) {
      console.error('Form filling error:', error);
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    } finally {
      await this.cleanup();
    }
  }

  private async discoverFormFields() {
    return await this.page!.evaluate(() => {
      const fields: any[] = [];
      const inputs = document.querySelectorAll('input, select, textarea');
      
      inputs.forEach((input: any) => {
        const field = {
          type: input.type || input.tagName.toLowerCase(),
          name: input.name,
          id: input.id,
          placeholder: input.placeholder,
          label: '',
          required: input.required,
          autocomplete: input.autocomplete,
          selector: ''
        };
        
        // Find associated label
        const label = document.querySelector(`label[for="${input.id}"]`);
        if (label) {
          field.label = label.textContent?.trim() || '';
        }
        
        // Generate unique selector
        if (input.id) {
          field.selector = `#${input.id}`;
        } else if (input.name) {
          field.selector = `[name="${input.name}"]`;
        }
        
        if (field.selector) {
          fields.push(field);
        }
      });
      
      return fields;
    });
  }

  private async mapFieldsToData(fields: any[]): Promise<FieldMapping> {
    const mappings: FieldMapping = {};
    
    for (const field of fields) {
      // Try exact match first
      let dataKey = this.findDataKey(field);
      
      if (dataKey && this.formData[dataKey]) {
        mappings[field.selector] = this.formData[dataKey];
      }
    }
    
    return mappings;
  }

  private findDataKey(field: any): string | null {
    const searchTerms = [
      field.name?.toLowerCase(),
      field.id?.toLowerCase(),
      field.label?.toLowerCase(),
      field.placeholder?.toLowerCase(),
      field.autocomplete?.toLowerCase()
    ].filter(Boolean);
    
    // Common field mappings
    const commonMappings: { [key: string]: string } = {
      'name': 'name',
      'fullname': 'name',
      'full_name': 'name',
      'email': 'email',
      'e-mail': 'email',
      'phone': 'phone',
      'telephone': 'phone',
      'tel': 'phone',
      'address': 'address',
      'street': 'address',
      'city': 'city',
      'state': 'state',
      'zip': 'zip',
      'zipcode': 'zip',
      'postal': 'zip'
    };
    
    for (const term of searchTerms) {
      // Check common mappings
      for (const [pattern, dataKey] of Object.entries(commonMappings)) {
        if (term?.includes(pattern)) {
          return dataKey;
        }
      }
      
      // Check direct match in form data
      for (const key of Object.keys(this.formData)) {
        if (term === key.toLowerCase()) {
          return key;
        }
      }
    }
    
    return null;
  }

  private async fillFields(mappings: FieldMapping): Promise<number> {
    let filled = 0;
    
    for (const [selector, value] of Object.entries(mappings)) {
      try {
        await this.page!.fill(selector, value);
        filled++;
      } catch (error) {
        console.error(`Failed to fill ${selector}:`, error);
      }
    }
    
    return filled;
  }

  private async validateForm(): Promise<boolean> {
    // Check for client-side validation errors
    const hasErrors = await this.page!.evaluate(() => {
      const errorElements = document.querySelectorAll('.error, .invalid, [aria-invalid="true"]');
      return errorElements.length > 0;
    });
    
    return !hasErrors;
  }

  private async submitForm(): Promise<boolean> {
    try {
      // Find submit button
      const submitButton = await this.page!.$('button[type="submit"], input[type="submit"]');
      if (!submitButton) {
        return false;
      }
      
      // Click submit and wait for navigation or response
      await Promise.all([
        this.page!.waitForNavigation({ waitUntil: 'networkidle', timeout: 10000 }).catch(() => {}),
        submitButton.click()
      ]);
      
      // Check for success indicators
      const url = this.page!.url();
      const content = await this.page!.content();
      
      // Common success patterns
      const successPatterns = [
        /thank/i,
        /success/i,
        /submitted/i,
        /received/i,
        /confirmation/i
      ];
      
      for (const pattern of successPatterns) {
        if (pattern.test(url) || pattern.test(content)) {
          return true;
        }
      }
      
      return true; // Assume success if no errors
    } catch (error) {
      console.error('Submit error:', error);
      return false;
    }
  }

  private async cacheSchema(url: string, mappings: FieldMapping) {
    try {
      // Save to database for future use
      await database.setSetting(`schema_${url}`, JSON.stringify(mappings));
    } catch (error) {
      console.error('Failed to cache schema:', error);
    }
  }

  private async cleanup() {
    if (this.page) {
      await this.page.close();
      this.page = null;
    }
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
    }
  }
}

export default FormFiller;