export class FieldMapper {
  constructor() {
    // Deterministic mapping rules
    this.mappingRules = {
      // Exact matches
      exact: {
        'firstName': ['first_name', 'firstname', 'fname', 'given_name'],
        'lastName': ['last_name', 'lastname', 'lname', 'surname', 'family_name'],
        'email': ['email_address', 'emailaddress', 'e-mail', 'mail'],
        'phone': ['phone_number', 'phonenumber', 'tel', 'telephone', 'mobile'],
        'address': ['street_address', 'streetaddress', 'address_line_1', 'address1'],
        'city': ['town', 'locality'],
        'state': ['province', 'region', 'state_province'],
        'zipCode': ['zip', 'postal_code', 'postalcode', 'postcode'],
        'country': ['nation', 'country_code'],
        'dateOfBirth': ['dob', 'birth_date', 'birthdate', 'birthday'],
        'ssn': ['social_security_number', 'social_security', 'tax_id'],
        'company': ['organization', 'employer', 'company_name'],
        'jobTitle': ['title', 'position', 'job_position', 'role'],
        'website': ['url', 'homepage', 'web_site'],
      },
      
      // Pattern-based matches
      patterns: {
        'firstName': [/first.*name/i, /f.*name/i, /given.*name/i],
        'lastName': [/last.*name/i, /l.*name/i, /surname/i, /family.*name/i],
        'email': [/e.*mail/i],
        'phone': [/phone/i, /tel/i, /mobile/i, /cell/i],
        'address': [/street/i, /address.*1/i],
        'city': [/city/i, /town/i],
        'state': [/state/i, /province/i],
        'zipCode': [/zip/i, /postal/i, /post.*code/i],
        'dateOfBirth': [/birth/i, /dob/i],
        'ssn': [/ssn/i, /social.*security/i],
      }
    };

    // Autocomplete attribute mappings
    this.autocompleteMap = {
      'name': 'firstName',
      'given-name': 'firstName',
      'family-name': 'lastName',
      'email': 'email',
      'tel': 'phone',
      'street-address': 'address',
      'address-line1': 'address',
      'locality': 'city',
      'region': 'state',
      'postal-code': 'zipCode',
      'country': 'country',
      'bday': 'dateOfBirth',
      'organization': 'company',
      'organization-title': 'jobTitle',
      'url': 'website'
    };
  }

  mapField(field, userData) {
    // Try autocomplete attribute first (most reliable)
    if (field.autocomplete && this.autocompleteMap[field.autocomplete]) {
      const dataKey = this.autocompleteMap[field.autocomplete];
      if (userData[dataKey]) {
        return dataKey;
      }
    }

    // Try exact field name/id matches
    const fieldIdentifiers = [
      field.name?.toLowerCase(),
      field.id?.toLowerCase(),
      field.ariaLabel?.toLowerCase(),
      field.placeholder?.toLowerCase()
    ].filter(Boolean);

    for (const identifier of fieldIdentifiers) {
      for (const [dataKey, aliases] of Object.entries(this.mappingRules.exact)) {
        if (identifier === dataKey.toLowerCase() || 
            aliases.some(alias => identifier === alias)) {
          if (userData[dataKey]) {
            return dataKey;
          }
        }
      }
    }

    // Try pattern matches
    const searchText = [
      field.name,
      field.id,
      field.label,
      field.ariaLabel,
      field.placeholder
    ].filter(Boolean).join(' ');

    for (const [dataKey, patterns] of Object.entries(this.mappingRules.patterns)) {
      if (patterns.some(pattern => pattern.test(searchText))) {
        if (userData[dataKey]) {
          return dataKey;
        }
      }
    }

    // Check label text
    if (field.label) {
      const labelLower = field.label.toLowerCase();
      for (const [dataKey, aliases] of Object.entries(this.mappingRules.exact)) {
        if (labelLower.includes(dataKey.toLowerCase()) ||
            aliases.some(alias => labelLower.includes(alias))) {
          if (userData[dataKey]) {
            return dataKey;
          }
        }
      }
    }

    return null;
  }

  requiresAIAssistance(field) {
    // Determine if a field needs AI assistance for mapping
    const ambiguousPatterns = [
      /tax.*id/i,
      /identification/i,
      /number/i,
      /code/i,
      /reference/i,
      /custom/i
    ];

    const searchText = [
      field.name,
      field.id,
      field.label,
      field.ariaLabel,
      field.placeholder,
      field.context
    ].filter(Boolean).join(' ');

    // Check if field matches ambiguous patterns
    if (ambiguousPatterns.some(pattern => pattern.test(searchText))) {
      return true;
    }

    // Check if it's a required field with no mapping
    if (field.required && !this.mapField(field, {})) {
      return true;
    }

    return false;
  }

  suggestDataKey(field, availableKeys) {
    // Suggest the most likely data key for a field
    const scores = {};

    for (const key of availableKeys) {
      scores[key] = this.calculateSimilarity(field, key);
    }

    // Sort by score and return top suggestion
    const sorted = Object.entries(scores)
      .sort(([, a], [, b]) => b - a);

    if (sorted.length > 0 && sorted[0][1] > 0.3) {
      return sorted[0][0];
    }

    return null;
  }

  calculateSimilarity(field, dataKey) {
    const fieldText = [
      field.name,
      field.id,
      field.label,
      field.ariaLabel,
      field.placeholder
    ].filter(Boolean).join(' ').toLowerCase();

    const keyWords = dataKey.replace(/([A-Z])/g, ' $1').toLowerCase().split(/\s+/);
    let score = 0;

    for (const word of keyWords) {
      if (fieldText.includes(word)) {
        score += 1 / keyWords.length;
      }
    }

    return score;
  }
}