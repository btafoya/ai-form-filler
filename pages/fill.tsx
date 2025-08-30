import React, { useState, useEffect } from 'react';
import Layout from '@/components/Layout';
import Link from 'next/link';
import { useRouter } from 'next/router';

export default function FillForm() {
  const router = useRouter();
  const [url, setUrl] = useState('');
  const [shelterName, setShelterName] = useState('');
  const [useGoogleSheets, setUseGoogleSheets] = useState(false);
  const [customData, setCustomData] = useState('');
  const [loading, setLoading] = useState(false);
  const [discoveringFields, setDiscoveringFields] = useState(false);
  const [message, setMessage] = useState('');
  const [jobId, setJobId] = useState('');
  const [discoveredFields, setDiscoveredFields] = useState<string[]>([]);
  const [fieldMapping, setFieldMapping] = useState<Record<string, string>>({}); // Maps display names to actual field names
  const [existingFields, setExistingFields] = useState<Record<string, string>>({});
  const [missingFields, setMissingFields] = useState<Record<string, string>>({});

  // Handle URL parameters and auto-discover form fields
  useEffect(() => {
    if (router.query.url) {
      const formUrl = decodeURIComponent(router.query.url as string);
      setUrl(formUrl);
      
      if (router.query.shelter) {
        setShelterName(decodeURIComponent(router.query.shelter as string));
      }
      
      // Auto-discover form fields when URL is provided
      discoverFormFields(formUrl);
    }
  }, [router.query]);

  // Discover form fields from the target URL
  const discoverFormFields = async (targetUrl: string) => {
    setDiscoveringFields(true);
    setMessage('Discovering form fields...');
    
    try {
      const response = await fetch('/api/forms/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: targetUrl }),
      });
      
      const result = await response.json();
      
      if (response.ok && result.fields) {
        setDiscoveredFields(result.fields);
        
        // If we have field details, create a mapping
        if (result.fieldDetails) {
          const mapping: Record<string, string> = {};
          result.fieldDetails.forEach((detail: { displayName: string; fieldName: string }) => {
            mapping[detail.displayName] = detail.fieldName;
          });
          setFieldMapping(mapping);
        }
        
        // Load existing Form Fields from Google Sheets
        await loadExistingFields(result.fields);
        
        setMessage(`Discovered ${result.fields.length} form fields`);
      } else {
        setMessage('Could not discover form fields');
      }
    } catch (error) {
      setMessage('Error discovering form fields');
    } finally {
      setDiscoveringFields(false);
    }
  };

  // Update Form Fields sheet with new fields
  const updateFormFieldsSheet = async (newFields: Record<string, string>) => {
    try {
      const response = await fetch('/api/sheets/form-fields', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields: newFields }),
      });
      
      if (response.ok) {
        setMessage('Form Fields sheet updated with new fields');
        // Clear missing fields since they're now saved
        setMissingFields({});
      }
    } catch (error) {
      console.error('Error updating Form Fields sheet:', error);
    }
  };

  // Load existing fields from Google Sheets and determine missing fields
  const loadExistingFields = async (formFields: string[]) => {
    try {
      const response = await fetch('/api/sheets/form-fields');
      const result = await response.json();
      
      if (response.ok && result.fields) {
        setExistingFields(result.fields);
        
        // Determine which fields are missing
        const missing: Record<string, string> = {};
        formFields.forEach(field => {
          if (!result.fields[field]) {
            missing[field] = ''; // Initialize with empty value
          }
        });
        
        setMissingFields(missing);
        
        // If there are missing fields, switch to custom data mode
        if (Object.keys(missing).length > 0) {
          setUseGoogleSheets(false);
          // Pre-populate custom data with existing fields and map to actual field names
          const combinedData: Record<string, string> = { ...result.fields };
          
          // Add missing fields with their actual field names if we have mapping
          Object.keys(missing).forEach(displayName => {
            const actualFieldName = fieldMapping[displayName] || displayName;
            combinedData[actualFieldName] = '';
          });
          
          setCustomData(JSON.stringify(combinedData, null, 2));
        } else {
          // All fields exist, use Google Sheets
          setUseGoogleSheets(true);
        }
      }
    } catch (error) {
      console.error('Error loading existing fields:', error);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!url) {
      setMessage('Please enter a URL');
      return;
    }

    setLoading(true);
    setMessage('');
    setJobId('');

    try {
      const payload: any = { url };
      let formData: Record<string, string> = {};
      
      if (useGoogleSheets) {
        payload.useGoogleSheets = true;
      } else if (customData) {
        // Parse custom data as JSON
        try {
          formData = JSON.parse(customData);
          payload.data = formData;
          
          // If there are missing fields, update the Form Fields sheet
          if (Object.keys(missingFields).length > 0) {
            const newFields: Record<string, string> = {};
            Object.keys(missingFields).forEach(displayName => {
              // Get the actual field name from mapping
              const actualFieldName = fieldMapping[displayName] || displayName;
              
              // Check if the user provided a value for this field
              if (formData[actualFieldName]) {
                // Store with display name as key for the sheet
                newFields[displayName] = formData[actualFieldName];
              }
            });
            
            if (Object.keys(newFields).length > 0) {
              // Update Form Fields sheet with new fields
              await updateFormFieldsSheet(newFields);
            }
          }
        } catch (error) {
          setMessage('Invalid JSON format for custom data');
          setLoading(false);
          return;
        }
      }

      const response = await fetch('/api/fill', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const result = await response.json();

      if (response.ok) {
        setJobId(result.id);
        setMessage(`Form filling job started! Job ID: ${result.id}`);
        setUrl('');
        setCustomData('');
      } else {
        setMessage(`Error: ${result.error}`);
      }
    } catch (error) {
      setMessage(`Error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setLoading(false);
    }
  };

  const checkJobStatus = async () => {
    if (!jobId) return;

    try {
      const response = await fetch(`/api/jobs/${jobId}`);
      const job = await response.json();

      if (job.status === 'completed') {
        setMessage(`Job completed successfully! Fields filled: ${job.result?.fieldsFilled || 0}`);
      } else if (job.status === 'failed') {
        setMessage(`Job failed: ${job.error}`);
      } else {
        setMessage(`Job is still ${job.status}...`);
      }
    } catch (error) {
      setMessage(`Error checking job status: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  };

  return (
    <Layout title="Fill Form - AI Form Filler">
      <div className="bg-gray-100 min-h-full">
        <div className="container mx-auto p-8">
          <div className="flex items-center justify-between mb-8">
            <h1 className="text-3xl font-bold">Fill Form</h1>
            <Link href="/" className="text-blue-600 hover:text-blue-800">
              ← Back to Dashboard
            </Link>
          </div>

          {/* Shelter Info */}
          {shelterName && (
            <div className="bg-gray-50 border border-gray-200 rounded-lg p-4 mb-6">
              <p className="text-sm text-gray-700">
                <i className="ri-home-heart-line mr-2"></i>
                Filling form for: <strong>{shelterName}</strong>
              </p>
            </div>
          )}

          {/* Missing Fields Alert */}
          {Object.keys(missingFields).length > 0 && (
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-6 mb-6">
              <h2 className="text-lg font-semibold text-yellow-900 mb-3">
                <i className="ri-alert-line mr-2"></i>
                New Form Fields Detected
              </h2>
              <p className="text-sm text-yellow-800 mb-3">
                This form contains fields not yet in your Form Fields sheet. Please fill in the values below.
              </p>
              <div className="bg-white rounded p-4">
                <p className="text-sm font-medium text-gray-700 mb-2">Missing Fields:</p>
                <ul className="text-sm text-gray-600 space-y-1">
                  {Object.keys(missingFields).map(field => (
                    <li key={field}>
                      • <strong>{field}</strong>
                      {fieldMapping[field] && fieldMapping[field] !== field && (
                        <span className="text-xs text-gray-500 ml-2">({fieldMapping[field]})</span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
              <p className="text-xs text-yellow-700 mt-3">
                These fields will be automatically added to your Form Fields sheet when you submit.
              </p>
            </div>
          )}

          {/* Form Fields Sheet Info */}
          {useGoogleSheets && Object.keys(missingFields).length === 0 && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-6 mb-6">
              <h2 className="text-lg font-semibold text-blue-900 mb-3">
                <i className="ri-information-line mr-2"></i>
                Using Google Sheets Data
              </h2>
              <p className="text-sm text-blue-800 mb-3">
                Form data will be loaded from the "Form Fields" sheet in your Google Sheet.
              </p>
              <div className="bg-white rounded p-4">
                <p className="text-sm font-medium text-gray-700 mb-2">All required fields are available!</p>
                <ul className="text-sm text-gray-600 space-y-1">
                  {discoveredFields.length > 0 && (
                    <li>• Found {discoveredFields.length} form fields</li>
                  )}
                </ul>
              </div>
            </div>
          )}

          {/* Main Form */}
          <div className="bg-white rounded-lg shadow-md p-6 mb-6">
            <form onSubmit={handleSubmit} className="space-y-6">
              <div>
                <label htmlFor="url" className="block text-sm font-medium text-gray-700 mb-2">
                  Form URL
                </label>
                <input
                  type="url"
                  id="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://example.com/form"
                  className="w-full px-4 py-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Data Source
                </label>
                
                <div className="space-y-3">
                  <label className="flex items-center">
                    <input
                      type="radio"
                      checked={useGoogleSheets}
                      onChange={() => {
                        setUseGoogleSheets(true);
                        setCustomData('');
                      }}
                      className="mr-3"
                    />
                    <span className="text-sm">Use Google Sheets "Form Fields" data</span>
                  </label>
                  
                  <label className="flex items-center">
                    <input
                      type="radio"
                      checked={!useGoogleSheets}
                      onChange={() => setUseGoogleSheets(false)}
                      className="mr-3"
                    />
                    <span className="text-sm">Use custom data (JSON)</span>
                  </label>
                </div>
              </div>

              {!useGoogleSheets && (
                <div>
                  <label htmlFor="customData" className="block text-sm font-medium text-gray-700 mb-2">
                    Custom Form Data (JSON)
                  </label>
                  <textarea
                    id="customData"
                    value={customData}
                    onChange={(e) => setCustomData(e.target.value)}
                    placeholder={'{\n  "name": "John Doe",\n  "email": "john@example.com",\n  "phone": "555-1234"\n}'}
                    rows={8}
                    className="w-full px-4 py-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500 font-mono text-sm"
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Enter form data as JSON key-value pairs (optional)
                  </p>
                </div>
              )}

              <div className="flex gap-4">
                <button
                  type="submit"
                  disabled={loading}
                  className="px-6 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
                >
                  {loading ? 'Starting...' : 'Start Form Filling'}
                </button>

                {jobId && (
                  <button
                    type="button"
                    onClick={checkJobStatus}
                    className="px-6 py-2 bg-gray-600 text-white rounded-md hover:bg-gray-700"
                  >
                    Check Status
                  </button>
                )}
              </div>
            </form>

            {message && (
              <div className={`mt-6 p-4 rounded-md ${
                message.includes('Error') || message.includes('failed')
                  ? 'bg-red-50 text-red-800'
                  : 'bg-green-50 text-green-800'
              }`}>
                <p className="text-sm">{message}</p>
              </div>
            )}
          </div>

          {/* Instructions */}
          <div className="bg-white rounded-lg shadow-md p-6">
            <h2 className="text-xl font-semibold mb-4">How It Works</h2>
            
            <div className="space-y-4 text-sm text-gray-600">
              <div className="flex gap-3">
                <span className="flex-shrink-0 w-8 h-8 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center font-semibold">
                  1
                </span>
                <div>
                  <p className="font-medium text-gray-900">Enter Form URL</p>
                  <p>Provide the URL of the form you want to fill</p>
                </div>
              </div>

              <div className="flex gap-3">
                <span className="flex-shrink-0 w-8 h-8 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center font-semibold">
                  2
                </span>
                <div>
                  <p className="font-medium text-gray-900">Choose Data Source</p>
                  <p>Either use data from your Google Sheet "Form Fields" or provide custom JSON data</p>
                </div>
              </div>

              <div className="flex gap-3">
                <span className="flex-shrink-0 w-8 h-8 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center font-semibold">
                  3
                </span>
                <div>
                  <p className="font-medium text-gray-900">Submit & Monitor</p>
                  <p>The form will be filled automatically, and results saved to "Form Completion Results" sheet</p>
                </div>
              </div>
            </div>

            <div className="mt-6 p-4 bg-gray-50 rounded">
              <p className="text-xs text-gray-600">
                <strong>Note:</strong> Make sure your Google Sheet has the "Form Fields" sheet set up with field names in row 1 and values in row 2. Results will be saved to the "Form Completion Results" sheet.
              </p>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}