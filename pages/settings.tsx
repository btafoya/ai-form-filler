import { useState, useEffect } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import Layout from '@/components/Layout';
import useSWR from 'swr';

const fetcher = (url: string) => fetch(url).then(res => res.json());

export default function Settings() {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [settings, setSettings] = useState({
    googlePlacesApiKey: '',
    googleSheetId: '',
    googleServiceAccountPath: '',
    headless: 'true',
    defaultRadius: '25',
    defaultTimeout: '30000',
    maxRetries: '3',
    enableLogging: 'true',
    logLevel: 'info'
  });
  
  const { data: settingsData, error: settingsError, mutate: mutateSettings } = useSWR('/api/settings', fetcher);
  const { data: statusData } = useSWR('/api/status', fetcher);

  useEffect(() => {
    if (settingsData) {
      setSettings(prevSettings => ({
        ...prevSettings,
        ...settingsData
      }));
    }
  }, [settingsData]);

  const handleSave = async () => {
    setLoading(true);
    setMessage('');
    
    try {
      const response = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings)
      });
      
      const result = await response.json();
      
      if (response.ok) {
        setMessage('Settings saved successfully');
        mutateSettings();
      } else {
        setMessage(`Error: ${result.error}`);
      }
    } catch (error) {
      setMessage(`Error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setLoading(false);
    }
  };

  const handleTestServices = async () => {
    setLoading(true);
    setMessage('');
    
    try {
      const response = await fetch('/api/settings/test');
      const result = await response.json();
      
      if (response.ok) {
        const messages = [];
        if (result.googlePlaces?.success) messages.push('✅ Google Places API');
        else messages.push('❌ Google Places API');
        
        if (result.googleSheets?.success) messages.push('✅ Google Sheets');
        else messages.push('❌ Google Sheets');
        
        if (result.database?.success) messages.push('✅ Database');
        else messages.push('❌ Database');
        
        setMessage(messages.join(' | '));
      } else {
        setMessage(`Error: ${result.error}`);
      }
    } catch (error) {
      setMessage(`Error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setLoading(false);
    }
  };

  const handleExportSettings = () => {
    const dataStr = JSON.stringify(settings, null, 2);
    const dataUri = 'data:application/json;charset=utf-8,'+ encodeURIComponent(dataStr);
    
    const exportFileDefaultName = `settings-${Date.now()}.json`;
    
    const linkElement = document.createElement('a');
    linkElement.setAttribute('href', dataUri);
    linkElement.setAttribute('download', exportFileDefaultName);
    linkElement.click();
    
    setMessage('Settings exported successfully');
  };

  const handleImportSettings = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const importedSettings = JSON.parse(e.target?.result as string);
        setSettings(prevSettings => ({
          ...prevSettings,
          ...importedSettings
        }));
        setMessage('Settings imported successfully');
      } catch (error) {
        setMessage('Error: Invalid settings file');
      }
    };
    reader.readAsText(file);
  };

  const handleInputChange = (key: string, value: string) => {
    setSettings(prev => ({
      ...prev,
      [key]: value
    }));
  };

  return (
    <Layout title="Settings - AI Form Filler">
      <div className="bg-gray-100 min-h-full">
        <div className="container mx-auto p-8">
          <div className="flex items-center justify-between mb-8">
            <h1 className="text-3xl font-bold">Settings</h1>
            <Link href="/" className="text-blue-600 hover:text-blue-800">
              ← Back to Dashboard
            </Link>
          </div>

          {/* Service Status */}
          <div className="bg-white rounded-lg shadow-md p-6 mb-6">
            <h2 className="text-xl font-semibold mb-4">Service Status</h2>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="flex items-center justify-between p-3 bg-gray-50 rounded">
                <span className="text-gray-600">Google Places API</span>
                <span className={`px-3 py-1 rounded-full text-sm ${
                  statusData?.services?.placesApi === 'configured'
                    ? 'bg-green-100 text-green-800'
                    : 'bg-red-100 text-red-800'
                }`}>
                  {statusData?.services?.placesApi || 'unknown'}
                </span>
              </div>
              
              <div className="flex items-center justify-between p-3 bg-gray-50 rounded">
                <span className="text-gray-600">Google Sheets</span>
                <span className={`px-3 py-1 rounded-full text-sm ${
                  statusData?.services?.googleSheets === 'configured'
                    ? 'bg-green-100 text-green-800'
                    : 'bg-red-100 text-red-800'
                }`}>
                  {statusData?.services?.googleSheets || 'unknown'}
                </span>
              </div>
              
              <div className="flex items-center justify-between p-3 bg-gray-50 rounded">
                <span className="text-gray-600">Cache</span>
                <span className={`px-3 py-1 rounded-full text-sm ${
                  statusData?.services?.cache === 'ready'
                    ? 'bg-green-100 text-green-800'
                    : 'bg-red-100 text-red-800'
                }`}>
                  {statusData?.services?.cache || 'unknown'}
                </span>
              </div>
            </div>
            
            <button
              onClick={handleTestServices}
              disabled={loading}
              className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
            >
              Test All Services
            </button>
          </div>

          {/* Google API Settings */}
          <div className="bg-white rounded-lg shadow-md p-6 mb-6">
            <h2 className="text-xl font-semibold mb-4">Google API Configuration</h2>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Google Places API Key
                </label>
                <input
                  type="password"
                  value={settings.googlePlacesApiKey}
                  onChange={(e) => handleInputChange('googlePlacesApiKey', e.target.value)}
                  placeholder="AIza..."
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                />
                <p className="mt-1 text-sm text-gray-500">
                  Used for searching animal shelters
                </p>
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Google Sheet ID
                </label>
                <input
                  type="text"
                  value={settings.googleSheetId}
                  onChange={(e) => handleInputChange('googleSheetId', e.target.value)}
                  placeholder="1fOUzzQB_..."
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                />
                <p className="mt-1 text-sm text-gray-500">
                  The ID from your Google Sheets URL
                </p>
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Service Account Key Path
                </label>
                <input
                  type="text"
                  value={settings.googleServiceAccountPath}
                  onChange={(e) => handleInputChange('googleServiceAccountPath', e.target.value)}
                  placeholder="/path/to/service-account-key.json"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                />
                <p className="mt-1 text-sm text-gray-500">
                  Path to your Google service account JSON file
                </p>
              </div>
            </div>
          </div>

          {/* Browser Settings */}
          <div className="bg-white rounded-lg shadow-md p-6 mb-6">
            <h2 className="text-xl font-semibold mb-4">Browser Configuration</h2>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Headless Mode
                </label>
                <select
                  value={settings.headless}
                  onChange={(e) => handleInputChange('headless', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="true">Enabled (Background)</option>
                  <option value="false">Disabled (Visible Browser)</option>
                </select>
                <p className="mt-1 text-sm text-gray-500">
                  Run browser in background or visible mode
                </p>
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Default Timeout (ms)
                </label>
                <input
                  type="number"
                  value={settings.defaultTimeout}
                  onChange={(e) => handleInputChange('defaultTimeout', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                />
                <p className="mt-1 text-sm text-gray-500">
                  Maximum time to wait for page loads
                </p>
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Max Retries
                </label>
                <input
                  type="number"
                  value={settings.maxRetries}
                  onChange={(e) => handleInputChange('maxRetries', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                />
                <p className="mt-1 text-sm text-gray-500">
                  Number of retry attempts for failed operations
                </p>
              </div>
            </div>
          </div>

          {/* Application Settings */}
          <div className="bg-white rounded-lg shadow-md p-6 mb-6">
            <h2 className="text-xl font-semibold mb-4">Application Settings</h2>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Default Search Radius (miles)
                </label>
                <input
                  type="number"
                  value={settings.defaultRadius}
                  onChange={(e) => handleInputChange('defaultRadius', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                />
                <p className="mt-1 text-sm text-gray-500">
                  Default radius for shelter searches
                </p>
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Enable Logging
                </label>
                <select
                  value={settings.enableLogging}
                  onChange={(e) => handleInputChange('enableLogging', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="true">Enabled</option>
                  <option value="false">Disabled</option>
                </select>
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Log Level
                </label>
                <select
                  value={settings.logLevel}
                  onChange={(e) => handleInputChange('logLevel', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="debug">Debug</option>
                  <option value="info">Info</option>
                  <option value="warn">Warning</option>
                  <option value="error">Error</option>
                </select>
                <p className="mt-1 text-sm text-gray-500">
                  Minimum log level to display
                </p>
              </div>
            </div>
          </div>

          {/* Import/Export Settings */}
          <div className="bg-white rounded-lg shadow-md p-6 mb-6">
            <h2 className="text-xl font-semibold mb-4">Import/Export Settings</h2>
            
            <div className="flex items-center space-x-4">
              <button
                onClick={handleExportSettings}
                className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700"
              >
                <i className="ri-download-line mr-2"></i>
                Export Settings
              </button>
              
              <label className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 cursor-pointer">
                <i className="ri-upload-line mr-2"></i>
                Import Settings
                <input
                  type="file"
                  accept=".json"
                  onChange={handleImportSettings}
                  className="hidden"
                />
              </label>
            </div>
            
            <p className="mt-4 text-sm text-gray-500">
              Export your settings for backup or import them on another instance
            </p>
          </div>

          {/* Message Display */}
          {message && (
            <div className={`p-4 rounded-md mb-6 ${
              message.includes('Error') || message.includes('❌')
                ? 'bg-red-50 text-red-800 border border-red-200'
                : 'bg-green-50 text-green-800 border border-green-200'
            }`}>
              {message}
            </div>
          )}

          {/* Save Button */}
          <div className="flex justify-end">
            <button
              onClick={handleSave}
              disabled={loading}
              className="px-6 py-3 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
            >
              {loading ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        </div>
      </div>
    </Layout>
  );
}