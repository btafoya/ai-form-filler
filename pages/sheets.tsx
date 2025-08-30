import { useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import Layout from '@/components/Layout';
import useSWR from 'swr';

const fetcher = (url: string) => fetch(url).then(res => res.json());

export default function Sheets() {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [syncType, setSyncType] = useState<'import' | 'export'>('export');
  const [sheetRange, setSheetRange] = useState('Shelters!A:K');
  
  const { data: sheetsData, error: sheetsError, mutate: mutateSheets } = useSWR('/api/sheets', fetcher, {
    refreshInterval: 5000
  });
  
  const { data: sheltersData } = useSWR('/api/shelters', fetcher);
  const { data: serviceAccountData } = useSWR('/api/sheets/service-account', fetcher);

  const handleSync = async () => {
    setLoading(true);
    setMessage('');
    
    try {
      const response = await fetch('/api/sheets/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          action: syncType,
          range: sheetRange 
        })
      });
      
      const result = await response.json();
      
      if (response.ok) {
        setMessage(`Successfully ${syncType === 'export' ? 'exported' : 'imported'} ${result.count || 0} records`);
        mutateSheets();
      } else {
        setMessage(`Error: ${result.error}`);
      }
    } catch (error) {
      setMessage(`Error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setLoading(false);
    }
  };

  const handleTestConnection = async () => {
    setLoading(true);
    setMessage('');
    
    try {
      const response = await fetch('/api/sheets/test');
      const result = await response.json();
      
      if (response.ok) {
        setMessage('Google Sheets connection successful!');
      } else {
        setMessage(`Connection failed: ${result.error}`);
      }
    } catch (error) {
      setMessage(`Error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Layout title="Google Sheets Integration - AI Form Filler">
      <div className="bg-gray-100 min-h-full">
        <div className="container mx-auto p-8">
          <div className="flex items-center justify-between mb-8">
            <h1 className="text-3xl font-bold">Google Sheets Integration</h1>
            <Link href="/" className="text-blue-600 hover:text-blue-800">
              ← Back to Dashboard
            </Link>
          </div>

          {/* Setup Instructions */}
          {!sheetsData?.connected && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-6 mb-6">
              <h2 className="text-lg font-semibold text-blue-900 mb-3">
                <i className="ri-information-line mr-2"></i>
                Setup Instructions
              </h2>
              <ol className="space-y-2 text-sm text-blue-800">
                <li>1. Open your Google Sheet in a browser</li>
                <li>2. Click the "Share" button in the top-right corner</li>
                <li>3. Share the sheet with this service account email:</li>
                {serviceAccountData?.email && (
                  <li className="ml-4">
                    <code className="bg-white px-3 py-1 rounded border border-blue-300 select-all">
                      {serviceAccountData.email}
                    </code>
                  </li>
                )}
                <li>4. Give it "Editor" permissions</li>
                <li>5. Click "Test Connection" below to verify access</li>
              </ol>
              {!serviceAccountData?.email && (
                <div className="mt-4 p-3 bg-yellow-100 rounded">
                  <p className="text-xs text-yellow-800">
                    <strong>Warning:</strong> Unable to retrieve service account email. Check your service account configuration.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Connection Status */}
          <div className="bg-white rounded-lg shadow-md p-6 mb-6">
            <h2 className="text-xl font-semibold mb-4">Connection Status</h2>
            
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-gray-600">Google Sheets API:</span>
                <span className={`px-3 py-1 rounded-full text-sm ${
                  sheetsData?.connected 
                    ? 'bg-green-100 text-green-800' 
                    : 'bg-red-100 text-red-800'
                }`}>
                  {sheetsData?.connected ? 'Connected' : 'Not Connected'}
                </span>
              </div>
              
              {sheetsData?.sheetId && (
                <div className="flex items-center justify-between">
                  <span className="text-gray-600">Sheet ID:</span>
                  <code className="text-sm bg-gray-100 px-2 py-1 rounded">
                    {sheetsData.sheetId}
                  </code>
                </div>
              )}
              
              <button
                onClick={handleTestConnection}
                disabled={loading}
                className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
              >
                Test Connection
              </button>
            </div>
          </div>

          {/* Sheet Names Configuration */}
          <div className="bg-white rounded-lg shadow-md p-6 mb-6">
            <h2 className="text-xl font-semibold mb-4">Sheet Names</h2>
            <p className="text-sm text-gray-600 mb-4">
              The application uses these sheet names within your Google Sheet:
            </p>
            
            <div className="space-y-3">
              <div className="flex items-center justify-between p-3 bg-gray-50 rounded">
                <div>
                  <span className="font-medium">Search Results</span>
                  <p className="text-xs text-gray-500">Stores discovered shelter information</p>
                </div>
                <code className="text-sm bg-white px-2 py-1 rounded border">
                  Search Results
                </code>
              </div>
              
              <div className="flex items-center justify-between p-3 bg-gray-50 rounded">
                <div>
                  <span className="font-medium">Form Fields</span>
                  <p className="text-xs text-gray-500">URLs to process in batch operations</p>
                </div>
                <code className="text-sm bg-white px-2 py-1 rounded border">
                  Form Fields
                </code>
              </div>
              
              <div className="flex items-center justify-between p-3 bg-gray-50 rounded">
                <div>
                  <span className="font-medium">Form Completion Results</span>
                  <p className="text-xs text-gray-500">Results from form filling operations</p>
                </div>
                <code className="text-sm bg-white px-2 py-1 rounded border">
                  Form Completion Results
                </code>
              </div>
            </div>
            
            <div className="mt-4 p-3 bg-blue-50 rounded">
              <p className="text-xs text-blue-800">
                <strong>Note:</strong> Make sure these sheets exist in your Google Sheet before syncing data.
              </p>
            </div>
          </div>

          {/* Sync Operations */}
          <div className="bg-white rounded-lg shadow-md p-6 mb-6">
            <h2 className="text-xl font-semibold mb-4">Data Sync</h2>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Sync Type
                </label>
                <div className="flex space-x-4">
                  <label className="flex items-center">
                    <input
                      type="radio"
                      value="export"
                      checked={syncType === 'export'}
                      onChange={(e) => setSyncType(e.target.value as 'import' | 'export')}
                      className="mr-2"
                    />
                    <span>Export to Sheets</span>
                  </label>
                  <label className="flex items-center">
                    <input
                      type="radio"
                      value="import"
                      checked={syncType === 'import'}
                      onChange={(e) => setSyncType(e.target.value as 'import' | 'export')}
                      className="mr-2"
                    />
                    <span>Import from Sheets</span>
                  </label>
                </div>
              </div>
              
              <div>
                <label htmlFor="range" className="block text-sm font-medium text-gray-700 mb-2">
                  Sheet Range
                </label>
                <input
                  type="text"
                  id="range"
                  value={sheetRange}
                  onChange={(e) => setSheetRange(e.target.value)}
                  placeholder="e.g., Shelters!A:K"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                />
                <p className="mt-1 text-sm text-gray-500">
                  Format: SheetName!StartColumn:EndColumn
                </p>
              </div>
              
              <div className="flex items-center space-x-4">
                <button
                  onClick={handleSync}
                  disabled={loading}
                  className="px-6 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 disabled:opacity-50"
                >
                  {loading ? 'Syncing...' : `${syncType === 'export' ? 'Export' : 'Import'} Data`}
                </button>
                
                {sheltersData?.shelters && syncType === 'export' && (
                  <span className="text-sm text-gray-600">
                    {sheltersData.shelters.length} shelters available to export
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Last Sync Info */}
          {sheetsData?.lastSync && (
            <div className="bg-white rounded-lg shadow-md p-6 mb-6">
              <h2 className="text-xl font-semibold mb-4">Last Sync</h2>
              <div className="space-y-2">
                <div className="flex justify-between">
                  <span className="text-gray-600">Type:</span>
                  <span className="font-medium">{sheetsData.lastSync.type}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Records:</span>
                  <span className="font-medium">{sheetsData.lastSync.count}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Time:</span>
                  <span className="font-medium">
                    {new Date(sheetsData.lastSync.timestamp).toLocaleString()}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Message Display */}
          {message && (
            <div className={`p-4 rounded-md mb-6 ${
              message.includes('Error') || message.includes('failed')
                ? 'bg-red-50 text-red-800 border border-red-200'
                : 'bg-green-50 text-green-800 border border-green-200'
            }`}>
              {message}
            </div>
          )}

          {/* Data Preview */}
          <div className="bg-white rounded-lg shadow-md p-6">
            <h2 className="text-xl font-semibold mb-4">Sheet Structure</h2>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Column</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Field</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Description</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  <tr>
                    <td className="px-4 py-2 text-sm">A</td>
                    <td className="px-4 py-2 text-sm font-medium">Name</td>
                    <td className="px-4 py-2 text-sm text-gray-600">Shelter name</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 text-sm">B</td>
                    <td className="px-4 py-2 text-sm font-medium">Address</td>
                    <td className="px-4 py-2 text-sm text-gray-600">Physical address</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 text-sm">C</td>
                    <td className="px-4 py-2 text-sm font-medium">Phone</td>
                    <td className="px-4 py-2 text-sm text-gray-600">Contact phone</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 text-sm">D</td>
                    <td className="px-4 py-2 text-sm font-medium">Website</td>
                    <td className="px-4 py-2 text-sm text-gray-600">Website URL</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 text-sm">E</td>
                    <td className="px-4 py-2 text-sm font-medium">Google Maps</td>
                    <td className="px-4 py-2 text-sm text-gray-600">Maps link</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 text-sm">F</td>
                    <td className="px-4 py-2 text-sm font-medium">Rating</td>
                    <td className="px-4 py-2 text-sm text-gray-600">Google rating</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 text-sm">G</td>
                    <td className="px-4 py-2 text-sm font-medium">Reviews</td>
                    <td className="px-4 py-2 text-sm text-gray-600">Review count</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 text-sm">H</td>
                    <td className="px-4 py-2 text-sm font-medium">Has Surrender Form</td>
                    <td className="px-4 py-2 text-sm text-gray-600">Yes/No</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 text-sm">I</td>
                    <td className="px-4 py-2 text-sm font-medium">Surrender Form URL</td>
                    <td className="px-4 py-2 text-sm text-gray-600">Form link</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 text-sm">J</td>
                    <td className="px-4 py-2 text-sm font-medium">Has Foster Form</td>
                    <td className="px-4 py-2 text-sm text-gray-600">Yes/No</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 text-sm">K</td>
                    <td className="px-4 py-2 text-sm font-medium">Foster Form URL</td>
                    <td className="px-4 py-2 text-sm text-gray-600">Form link</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}