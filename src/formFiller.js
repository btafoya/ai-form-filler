import { chromium } from 'playwright';
import { FieldMapper } from './fieldMapper.js';
import { FormAnalyzer } from './formAnalyzer.js';

export class FormFiller {
  constructor({ dataSource, schemaCache, headless = true }) {
    this.dataSource = dataSource;
    this.schemaCache = schemaCache;
    this.headless = headless;
    this.fieldMapper = new FieldMapper();
    this.formAnalyzer = new FormAnalyzer();
  }

  async fillForm(url) {
    const browser = await chromium.launch({ headless: this.headless });
    const context = await browser.newContext();
    const page = await context.newPage();

    try {
      // Phase 1: Navigate and Discover
      await page.goto(url, { waitUntil: 'networkidle' });
      const formMetadata = await this.discoverFormFields(page);

      // Check cache for existing schema
      let fieldMappings = await this.schemaCache.get(url);
      
      if (!fieldMappings) {
        // Phase 2: Map fields to data
        const userData = await this.dataSource.getUserData();
        fieldMappings = await this.mapFieldsToData(formMetadata, userData);
        
        // Cache the successful mappings
        await this.schemaCache.set(url, fieldMappings);
      }

      // Phase 3: Fill fields
      await this.fillFields(page, fieldMappings);

      // Phase 4: Validate
      const validationResult = await this.validateForm(page);
      
      if (!validationResult.valid) {
        throw new Error(`Validation failed: ${validationResult.errors.join(', ')}`);
      }

      // Phase 5: Submit
      const submitResult = await this.submitForm(page);

      // Phase 6: Save form mappings back to Google Sheets
      if (submitResult.submitted) {
        // Enrich mappings with field names from metadata
        const enrichedMappings = {};
        for (const [selector, mapping] of Object.entries(fieldMappings)) {
          const fieldMeta = formMetadata.find(f => f.selector === selector);
          enrichedMappings[selector] = {
            ...mapping,
            fieldName: fieldMeta?.label || fieldMeta?.name || fieldMeta?.id || ''
          };
        }
        
        // Save to Google Sheets
        await this.dataSource.saveFormMapping(url, enrichedMappings);
        
        // Update URL status
        await this.dataSource.updateUrlStatus(url, 'completed', `Filled ${Object.keys(fieldMappings).length} fields`);
      }
      
      return {
        success: true,
        url,
        fieldsFilled: Object.keys(fieldMappings).length,
        submitResult
      };

    } catch (error) {
      console.error('Form filling error:', error);
      return {
        success: false,
        url,
        error: error.message
      };
    } finally {
      await browser.close();
    }
  }

  async discoverFormFields(page) {
    return await page.evaluate(() => {
      const inputs = document.querySelectorAll('input, select, textarea');
      const fields = [];

      inputs.forEach(input => {
        const field = {
          tagName: input.tagName.toLowerCase(),
          type: input.type || 'text',
          name: input.name,
          id: input.id,
          placeholder: input.placeholder,
          autocomplete: input.autocomplete,
          required: input.required,
          ariaLabel: input.getAttribute('aria-label'),
          selector: null
        };

        // Generate stable selector
        if (input.id) {
          field.selector = `#${input.id}`;
        } else if (input.name) {
          field.selector = `[name="${input.name}"]`;
        } else {
          // Fallback to complex selector
          const index = Array.from(document.querySelectorAll(input.tagName)).indexOf(input);
          field.selector = `${input.tagName}:nth-of-type(${index + 1})`;
        }

        // Find associated label
        const label = document.querySelector(`label[for="${input.id}"]`) || 
                     input.closest('label');
        if (label) {
          field.label = label.textContent.trim();
        }

        // Get surrounding context
        const parent = input.closest('div, fieldset, section');
        if (parent) {
          field.context = parent.textContent.substring(0, 100).trim();
        }

        fields.push(field);
      });

      return fields;
    });
  }

  async mapFieldsToData(formMetadata, userData) {
    const mappings = {};

    for (const field of formMetadata) {
      // Try deterministic mapping first
      const dataKey = this.fieldMapper.mapField(field, userData);
      
      if (dataKey) {
        mappings[field.selector] = {
          value: userData[dataKey],
          type: field.type,
          dataKey
        };
      } else if (this.fieldMapper.requiresAIAssistance(field)) {
        // Fall back to AI for ambiguous fields
        const aiMapping = await this.formAnalyzer.analyzeField(field, userData);
        if (aiMapping) {
          mappings[field.selector] = aiMapping;
        }
      }
    }

    return mappings;
  }

  async fillFields(page, fieldMappings) {
    for (const [selector, mapping] of Object.entries(fieldMappings)) {
      try {
        const element = await page.$(selector);
        if (!element) continue;

        switch (mapping.type) {
          case 'text':
          case 'email':
          case 'tel':
          case 'number':
          case 'password':
            await element.fill(mapping.value.toString());
            break;
          
          case 'select':
          case 'select-one':
            await element.selectOption(mapping.value);
            break;
          
          case 'checkbox':
            if (mapping.value) {
              await element.check();
            }
            break;
          
          case 'radio':
            if (mapping.value) {
              await element.click();
            }
            break;
          
          case 'file':
            if (mapping.value) {
              await element.setInputFiles(mapping.value);
            }
            break;
        }

        // Trigger change events
        await element.dispatchEvent('change');
        await element.dispatchEvent('input');
        
      } catch (error) {
        console.warn(`Failed to fill field ${selector}:`, error.message);
      }
    }
  }

  async validateForm(page) {
    return await page.evaluate(() => {
      const form = document.querySelector('form');
      if (!form) {
        return { valid: true, errors: [] };
      }

      // Check HTML5 validation
      const valid = form.checkValidity();
      const errors = [];

      if (!valid) {
        const inputs = form.querySelectorAll('input, select, textarea');
        inputs.forEach(input => {
          if (!input.checkValidity()) {
            errors.push(`${input.name || input.id}: ${input.validationMessage}`);
          }
        });
      }

      return { valid, errors };
    });
  }

  async submitForm(page) {
    // Find and click submit button
    const submitButton = await page.$('button[type="submit"], input[type="submit"], button:has-text("Submit")');
    
    if (submitButton) {
      await submitButton.click();
      
      // Wait for navigation or response
      await Promise.race([
        page.waitForNavigation({ waitUntil: 'networkidle' }),
        page.waitForTimeout(5000)
      ]);

      // Check for success indicators
      const currentUrl = page.url();
      const successIndicators = await page.evaluate(() => {
        const successMessages = document.querySelectorAll('.success, .alert-success, [role="alert"]');
        return successMessages.length > 0;
      });

      return {
        submitted: true,
        newUrl: currentUrl,
        hasSuccessIndicators: successIndicators
      };
    }

    return { submitted: false };
  }
}