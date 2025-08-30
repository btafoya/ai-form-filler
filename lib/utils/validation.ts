/**
 * Input validation utilities for API endpoints
 */

import { NextApiRequest, NextApiResponse } from 'next';

export interface ValidationRule {
  required?: boolean;
  type?: 'string' | 'number' | 'boolean' | 'object' | 'array';
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  pattern?: RegExp;
  custom?: (value: any) => boolean | string;
}

export interface ValidationSchema {
  [key: string]: ValidationRule;
}

export class ValidationError extends Error {
  public field: string;
  public value: any;

  constructor(field: string, message: string, value?: any) {
    super(message);
    this.name = 'ValidationError';
    this.field = field;
    this.value = value;
  }
}

export function validateField(
  fieldName: string,
  value: any,
  rules: ValidationRule
): void {
  // Check required
  if (rules.required && (value === undefined || value === null || value === '')) {
    throw new ValidationError(fieldName, `${fieldName} is required`);
  }

  // If not required and value is empty, skip other validations
  if (!value && !rules.required) return;

  // Check type
  if (rules.type) {
    const actualType = Array.isArray(value) ? 'array' : typeof value;
    if (actualType !== rules.type) {
      throw new ValidationError(
        fieldName,
        `${fieldName} must be of type ${rules.type}`,
        value
      );
    }
  }

  // String validations
  if (typeof value === 'string') {
    if (rules.minLength && value.length < rules.minLength) {
      throw new ValidationError(
        fieldName,
        `${fieldName} must be at least ${rules.minLength} characters long`,
        value
      );
    }
    if (rules.maxLength && value.length > rules.maxLength) {
      throw new ValidationError(
        fieldName,
        `${fieldName} must not exceed ${rules.maxLength} characters`,
        value
      );
    }
    if (rules.pattern && !rules.pattern.test(value)) {
      throw new ValidationError(
        fieldName,
        `${fieldName} format is invalid`,
        value
      );
    }
  }

  // Number validations
  if (typeof value === 'number') {
    if (rules.min !== undefined && value < rules.min) {
      throw new ValidationError(
        fieldName,
        `${fieldName} must be at least ${rules.min}`,
        value
      );
    }
    if (rules.max !== undefined && value > rules.max) {
      throw new ValidationError(
        fieldName,
        `${fieldName} must not exceed ${rules.max}`,
        value
      );
    }
  }

  // Custom validation
  if (rules.custom) {
    const result = rules.custom(value);
    if (result !== true) {
      throw new ValidationError(
        fieldName,
        typeof result === 'string' ? result : `${fieldName} validation failed`,
        value
      );
    }
  }
}

export function validateRequest(
  data: any,
  schema: ValidationSchema
): void {
  const errors: ValidationError[] = [];

  for (const [field, rules] of Object.entries(schema)) {
    try {
      validateField(field, data[field], rules);
    } catch (error) {
      if (error instanceof ValidationError) {
        errors.push(error);
      }
    }
  }

  if (errors.length > 0) {
    const errorMessage = errors.map(e => e.message).join(', ');
    throw new Error(`Validation failed: ${errorMessage}`);
  }
}

/**
 * Validation middleware for API routes
 */
export function withValidation(
  schema: ValidationSchema,
  handler: (req: NextApiRequest, res: NextApiResponse) => Promise<void>
) {
  return async (req: NextApiRequest, res: NextApiResponse) => {
    try {
      const data = req.method === 'GET' ? req.query : req.body;
      validateRequest(data, schema);
      await handler(req, res);
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('Validation failed:')) {
        return res.status(400).json({ error: error.message });
      }
      throw error;
    }
  };
}

// Common validation schemas
export const schemas = {
  shelterSearch: {
    location: {
      required: true,
      type: 'string' as const,
      minLength: 2,
      maxLength: 200
    },
    radius: {
      type: 'number' as const,
      min: 1609.34, // 1 mile in meters
      max: 160934  // 100 miles in meters
    }
  },
  
  formFill: {
    url: {
      required: true,
      type: 'string' as const,
      pattern: /^https?:\/\/.+/,
      maxLength: 2000
    },
    data: {
      type: 'object' as const
    }
  },

  batchProcess: {
    urls: {
      type: 'array' as const,
      custom: (value: any[]) => {
        if (!Array.isArray(value)) return 'URLs must be an array';
        if (value.length === 0) return 'At least one URL is required';
        if (value.length > 100) return 'Maximum 100 URLs allowed per batch';
        return value.every(url => typeof url === 'string' && /^https?:\/\/.+/.test(url)) 
          || 'All URLs must be valid';
      }
    },
    useGoogleSheets: {
      type: 'boolean' as const
    },
    sheetRange: {
      type: 'string' as const,
      maxLength: 100
    }
  }
};