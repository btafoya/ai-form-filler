export class FormAnalyzer {
  constructor() {
    // Context patterns for AI-assisted field analysis
    this.contextPatterns = {
      financial: ['tax', 'bank', 'account', 'routing', 'credit', 'payment'],
      identity: ['ssn', 'social', 'license', 'passport', 'identification'],
      contact: ['phone', 'email', 'address', 'contact'],
      employment: ['employer', 'job', 'position', 'company', 'work'],
      personal: ['birth', 'age', 'gender', 'marital', 'spouse']
    };
  }

  async analyzeField(field, userData) {
    // This method would typically call an AI service
    // For now, we'll use heuristics
    
    const context = this.extractContext(field);
    const category = this.categorizeField(context);
    
    // Try to match based on category
    const possibleKeys = this.getPossibleKeysForCategory(category, userData);
    
    if (possibleKeys.length === 1) {
      return {
        value: userData[possibleKeys[0]],
        type: field.type,
        dataKey: possibleKeys[0],
        confidence: 0.8
      };
    } else if (possibleKeys.length > 1) {
      // Use additional heuristics to narrow down
      const bestMatch = this.findBestMatch(field, possibleKeys, userData);
      if (bestMatch) {
        return {
          value: userData[bestMatch],
          type: field.type,
          dataKey: bestMatch,
          confidence: 0.6
        };
      }
    }

    // If still ambiguous, would call AI here
    // For now, return null
    return null;
  }

  extractContext(field) {
    return {
      name: field.name,
      id: field.id,
      label: field.label,
      placeholder: field.placeholder,
      ariaLabel: field.ariaLabel,
      context: field.context,
      type: field.type,
      required: field.required
    };
  }

  categorizeField(context) {
    const allText = Object.values(context)
      .filter(v => typeof v === 'string')
      .join(' ')
      .toLowerCase();

    for (const [category, patterns] of Object.entries(this.contextPatterns)) {
      if (patterns.some(pattern => allText.includes(pattern))) {
        return category;
      }
    }

    return 'unknown';
  }

  getPossibleKeysForCategory(category, userData) {
    const categoryMappings = {
      financial: ['ssn'],
      identity: ['ssn', 'dateOfBirth'],
      contact: ['email', 'phone', 'address', 'city', 'state', 'zipCode'],
      employment: ['company', 'jobTitle'],
      personal: ['firstName', 'lastName', 'dateOfBirth']
    };

    const possibleKeys = categoryMappings[category] || [];
    return possibleKeys.filter(key => userData[key]);
  }

  findBestMatch(field, possibleKeys, userData) {
    // Use field type to narrow down
    if (field.type === 'email' && possibleKeys.includes('email')) {
      return 'email';
    }
    if (field.type === 'tel' && possibleKeys.includes('phone')) {
      return 'phone';
    }
    if (field.type === 'date' && possibleKeys.includes('dateOfBirth')) {
      return 'dateOfBirth';
    }

    // Use field length constraints
    if (field.maxLength) {
      const validKeys = possibleKeys.filter(key => {
        const value = userData[key]?.toString() || '';
        return value.length <= field.maxLength;
      });
      if (validKeys.length === 1) {
        return validKeys[0];
      }
    }

    // Return the first possible key as fallback
    return possibleKeys[0];
  }

  async validateFieldValue(field, value) {
    // Validate that a value is appropriate for a field
    const validators = {
      email: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
      tel: (v) => /^[\d\s\-\(\)\+]+$/.test(v),
      number: (v) => !isNaN(parseFloat(v)),
      date: (v) => !isNaN(Date.parse(v)),
      url: (v) => {
        try {
          new URL(v);
          return true;
        } catch {
          return false;
        }
      }
    };

    const validator = validators[field.type];
    if (validator) {
      return validator(value);
    }

    // Check required field
    if (field.required && !value) {
      return false;
    }

    // Check min/max length
    if (field.minLength && value.length < field.minLength) {
      return false;
    }
    if (field.maxLength && value.length > field.maxLength) {
      return false;
    }

    return true;
  }
}