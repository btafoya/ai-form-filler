import type { NextApiRequest, NextApiResponse } from 'next';
import { chromium } from 'playwright';
import logger from '@/lib/utils/logger';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { url } = req.body;

  if (!url) {
    return res.status(400).json({ error: 'URL is required' });
  }

  let browser = null;
  
  try {
    logger.info('Discovering form fields', { url });
    
    // Launch browser
    browser = await chromium.launch({ 
      headless: process.env.HEADLESS !== 'false' 
    });
    
    const page = await browser.newPage();
    
    // Navigate to the form URL
    await page.goto(url, { 
      waitUntil: 'networkidle',
      timeout: 30000 
    });
    
    // Wait a bit for any dynamic content
    await page.waitForTimeout(2000);
    
    // Discover form fields with better naming
    const fields = await page.evaluate(() => {
      const fieldMap = new Map<string, string>();
      
      // Helper function to create a clean field name from text
      const cleanFieldName = (text: string): string => {
        return text
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9\s]/g, '') // Remove special chars
          .replace(/\s+/g, '_') // Replace spaces with underscores
          .substring(0, 50); // Limit length
      };
      
      // Find all input elements
      const inputs = document.querySelectorAll('input, select, textarea');
      
      inputs.forEach((input: any) => {
        // Skip hidden, submit, button inputs
        if (input.type === 'hidden' || 
            input.type === 'submit' || 
            input.type === 'button') {
          return;
        }
        
        // For checkboxes and radio buttons, include them with their values
        if (input.type === 'checkbox' || input.type === 'radio') {
          // Get label text for better naming
          const label = input.closest('label') || 
                       document.querySelector(`label[for="${input.id}"]`);
          if (label) {
            const labelText = label.textContent?.trim() || '';
            const cleanName = cleanFieldName(labelText);
            if (cleanName) {
              fieldMap.set(cleanName, input.name || input.id || cleanName);
              return;
            }
          }
          // Skip if no good label found
          return;
        }
        
        // For other input types, try to get a meaningful field name
        let displayName = '';
        let actualName = input.name || input.id || '';
        
        // Try to find associated label first
        const label = input.closest('label') || 
                     document.querySelector(`label[for="${input.id}"]`);
        if (label) {
          // Get label text, excluding the input element itself
          const labelClone = label.cloneNode(true) as HTMLElement;
          const inputInLabel = labelClone.querySelector('input, select, textarea');
          if (inputInLabel) {
            inputInLabel.remove();
          }
          const labelText = labelClone.textContent?.trim() || '';
          if (labelText && labelText.length > 0) {
            displayName = cleanFieldName(labelText);
          }
        }
        
        // If no label, try placeholder
        if (!displayName && input.placeholder) {
          displayName = cleanFieldName(input.placeholder);
        }
        
        // If no placeholder, try aria-label
        if (!displayName && input.getAttribute('aria-label')) {
          displayName = cleanFieldName(input.getAttribute('aria-label'));
        }
        
        // If still no display name, try to parse the name attribute
        if (!displayName && actualName) {
          // Handle cases like form_fields[name] -> name
          const match = actualName.match(/\[([^\]]+)\]/);
          if (match) {
            displayName = cleanFieldName(match[1]);
          } else {
            displayName = cleanFieldName(actualName);
          }
        }
        
        // Add field if we found a name
        if (displayName && actualName) {
          // Store both display name and actual form field name
          fieldMap.set(displayName, actualName);
        } else if (actualName) {
          // Just use the actual name if no display name found
          fieldMap.set(actualName, actualName);
        }
      });
      
      // Return an object with both display names and actual field names
      const result: { displayName: string; fieldName: string }[] = [];
      fieldMap.forEach((fieldName, displayName) => {
        result.push({ displayName, fieldName });
      });
      return result;
    });
    
    logger.info('Form fields discovered', { url, count: fields.length });
    
    // Extract just the display names for backward compatibility
    const displayNames = fields.map(f => f.displayName);
    
    res.status(200).json({ 
      success: true,
      fields: displayNames,
      fieldDetails: fields, // Include full details with display and actual names
      count: fields.length
    });
    
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    logger.error('Failed to discover form fields', { url, error: errorMessage });
    res.status(500).json({ 
      error: `Failed to discover form fields: ${errorMessage}` 
    });
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}