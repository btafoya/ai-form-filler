import { useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import Layout from '@/components/Layout';
import useSWR from 'swr';

const fetcher = (url: string) => fetch(url).then(res => res.json());

export default function Cache() {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set());
  
  const { data: cacheData, error: cacheError, mutate: mutateCache } = useSWR('/api/cache', fetcher, {
    refreshInterval: 5000
  });
  
  const { data: statsData } = useSWR('/api/statistics', fetcher);

  const handleClearAll = async () => {
    if (!confirm('Are you sure you want to clear all cache entries? This action cannot be undone.')) {
      return;
    }
    
    setLoading(true);
    setMessage('');
    
    try {
      const response = await fetch('/api/cache/clear', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ all: true })
      });
      
      const result = await response.json();
      
      if (response.ok) {
        setMessage(`Successfully cleared ${result.cleared || 0} cache entries`);
        setSelectedItems(new Set());
        mutateCache();
      } else {
        setMessage(`Error: ${result.error}`);
      }
    } catch (error) {
      setMessage(`Error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setLoading(false);
    }
  };

  const handleClearSelected = async () => {
    if (selectedItems.size === 0) {
      setMessage('No items selected');
      return;
    }
    
    setLoading(true);
    setMessage('');
    
    try {
      const response = await fetch('/api/cache/clear', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keys: Array.from(selectedItems) })
      });
      
      const result = await response.json();
      
      if (response.ok) {
        setMessage(`Successfully cleared ${result.cleared || 0} cache entries`);
        setSelectedItems(new Set());
        mutateCache();
      } else {
        setMessage(`Error: ${result.error}`);
      }
    } catch (error) {
      setMessage(`Error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setLoading(false);
    }
  };

  const handleExport = async () => {
    setLoading(true);
    setMessage('');
    
    try {
      const response = await fetch('/api/cache/export');
      
      if (response.ok) {
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.style.display = 'none';
        a.href = url;
        a.download = `cache-export-${Date.now()}.json`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        setMessage('Cache exported successfully');
      } else {
        const result = await response.json();
        setMessage(`Error: ${result.error}`);
      }
    } catch (error) {
      setMessage(`Error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setLoading(false);
    }
  };

  const toggleSelection = (key: string) => {
    const newSelection = new Set(selectedItems);
    if (newSelection.has(key)) {
      newSelection.delete(key);
    } else {
      newSelection.add(key);
    }
    setSelectedItems(newSelection);
  };

  const toggleSelectAll = () => {
    if (cacheData?.entries && selectedItems.size === cacheData.entries.length) {
      setSelectedItems(new Set());
    } else if (cacheData?.entries) {
      setSelectedItems(new Set(cacheData.entries.map((e: any) => e.key)));
    }
  };

  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return (
    <Layout title="Cache Management - AI Form Filler">
      <div className="bg-gray-100 min-h-full">
        <div className="container mx-auto p-8">
          <div className="flex items-center justify-between mb-8">
            <h1 className="text-3xl font-bold">Cache Management</h1>
            <Link href="/" className="text-blue-600 hover:text-blue-800">
              ← Back to Dashboard
            </Link>
          </div>

          {/* Cache Statistics */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-6">
            <div className="bg-white rounded-lg shadow-md p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-600">Total Entries</p>
                  <p className="text-2xl font-bold text-gray-900">
                    {cacheData?.stats?.totalEntries || 0}
                  </p>
                </div>
                <i className="ri-database-2-line text-3xl text-blue-500"></i>
              </div>
            </div>

            <div className="bg-white rounded-lg shadow-md p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-600">Cache Size</p>
                  <p className="text-2xl font-bold text-gray-900">
                    {formatBytes(cacheData?.stats?.totalSize || 0)}
                  </p>
                </div>
                <i className="ri-hard-drive-2-line text-3xl text-green-500"></i>
              </div>
            </div>

            <div className="bg-white rounded-lg shadow-md p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-600">Form Schemas</p>
                  <p className="text-2xl font-bold text-gray-900">
                    {cacheData?.stats?.formSchemas || 0}
                  </p>
                </div>
                <i className="ri-file-list-3-line text-3xl text-purple-500"></i>
              </div>
            </div>

            <div className="bg-white rounded-lg shadow-md p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-600">Field Mappings</p>
                  <p className="text-2xl font-bold text-gray-900">
                    {cacheData?.stats?.fieldMappings || 0}
                  </p>
                </div>
                <i className="ri-links-line text-3xl text-orange-500"></i>
              </div>
            </div>
          </div>

          {/* Cache Actions */}
          <div className="bg-white rounded-lg shadow-md p-6 mb-6">
            <h2 className="text-xl font-semibold mb-4">Cache Actions</h2>
            
            <div className="flex flex-wrap gap-4">
              <button
                onClick={handleClearSelected}
                disabled={loading || selectedItems.size === 0}
                className="px-4 py-2 bg-yellow-600 text-white rounded-md hover:bg-yellow-700 disabled:opacity-50"
              >
                <i className="ri-delete-bin-line mr-2"></i>
                Clear Selected ({selectedItems.size})
              </button>
              
              <button
                onClick={handleClearAll}
                disabled={loading}
                className="px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 disabled:opacity-50"
              >
                <i className="ri-delete-bin-2-line mr-2"></i>
                Clear All Cache
              </button>
              
              <button
                onClick={handleExport}
                disabled={loading}
                className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
              >
                <i className="ri-download-line mr-2"></i>
                Export Cache
              </button>
              
              <button
                onClick={() => mutateCache()}
                disabled={loading}
                className="px-4 py-2 bg-gray-600 text-white rounded-md hover:bg-gray-700 disabled:opacity-50"
              >
                <i className="ri-refresh-line mr-2"></i>
                Refresh
              </button>
            </div>
          </div>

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

          {/* Cache Entries Table */}
          <div className="bg-white rounded-lg shadow-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-semibold">Cache Entries</h2>
              <button
                onClick={toggleSelectAll}
                className="text-sm text-blue-600 hover:text-blue-800"
              >
                {cacheData?.entries && selectedItems.size === cacheData.entries.length
                  ? 'Deselect All'
                  : 'Select All'}
              </button>
            </div>
            
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-2 text-left">
                      <input
                        type="checkbox"
                        checked={cacheData?.entries && selectedItems.size === cacheData.entries.length}
                        onChange={toggleSelectAll}
                        className="rounded"
                      />
                    </th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Type</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Key</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Size</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Created</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Last Accessed</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Hits</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {cacheData?.entries?.map((entry: any) => (
                    <tr key={entry.key} className="hover:bg-gray-50">
                      <td className="px-4 py-2">
                        <input
                          type="checkbox"
                          checked={selectedItems.has(entry.key)}
                          onChange={() => toggleSelection(entry.key)}
                          className="rounded"
                        />
                      </td>
                      <td className="px-4 py-2">
                        <span className={`px-2 py-1 text-xs rounded-full ${
                          entry.type === 'form_schema'
                            ? 'bg-blue-100 text-blue-800'
                            : entry.type === 'field_mapping'
                            ? 'bg-purple-100 text-purple-800'
                            : 'bg-gray-100 text-gray-800'
                        }`}>
                          {entry.type}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-sm font-mono truncate max-w-xs" title={entry.key}>
                        {entry.key}
                      </td>
                      <td className="px-4 py-2 text-sm">{formatBytes(entry.size)}</td>
                      <td className="px-4 py-2 text-sm text-gray-600">
                        {new Date(entry.created_at).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-2 text-sm text-gray-600">
                        {new Date(entry.last_accessed).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-2 text-sm">{entry.hit_count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              
              {(!cacheData?.entries || cacheData.entries.length === 0) && (
                <div className="text-center py-8 text-gray-500">
                  <i className="ri-inbox-line text-4xl mb-2"></i>
                  <p>No cache entries found</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}