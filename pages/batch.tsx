import React, { useState } from 'react';
import Layout from '@/components/Layout';
import useSWR from 'swr';

const fetcher = (url: string) => fetch(url).then((res) => res.json());

interface BatchJob {
  id: string;
  type: string;
  status: 'running' | 'completed' | 'failed';
  result?: {
    total: number;
    processed: number;
    successful: number;
    failed: number;
    urls?: string[];
  };
  error?: string;
  started_at: string;
  completed_at?: string;
}

export default function Batch() {
  const [urls, setUrls] = useState('');
  const [processing, setProcessing] = useState(false);
  const [currentBatch, setCurrentBatch] = useState<BatchJob | null>(null);
  const [useGoogleSheets, setUseGoogleSheets] = useState(false);
  const [sheetRange, setSheetRange] = useState('URLs!A:A');

  const { data: batchJobs, mutate } = useSWR<BatchJob[]>('/api/jobs?type=batch', fetcher);

  const handleBatchProcess = async (e: React.FormEvent) => {
    e.preventDefault();
    
    const urlList = useGoogleSheets ? [] : urls.split('\n').filter(u => u.trim());
    
    if (!useGoogleSheets && urlList.length === 0) {
      alert('Please enter at least one URL');
      return;
    }

    setProcessing(true);
    setCurrentBatch(null);

    try {
      const response = await fetch('/api/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          urls: urlList,
          useGoogleSheets,
          sheetRange
        })
      });

      const job = await response.json();
      
      if (response.ok) {
        setCurrentBatch(job);
        // Poll for job completion
        const pollInterval = setInterval(async () => {
          const statusResponse = await fetch(`/api/jobs/${job.id}`);
          const updatedJob = await statusResponse.json();
          
          setCurrentBatch(updatedJob);
          
          if (updatedJob.status !== 'running') {
            clearInterval(pollInterval);
            setProcessing(false);
            mutate();
          }
        }, 3000);
      } else {
        setProcessing(false);
        alert(`Error: ${job.error}`);
      }
    } catch (error) {
      setProcessing(false);
      alert('Failed to start batch processing');
    }
  };

  return (
    <Layout title="Batch Processing - AI Form Filler">
      <div className="p-8">
        <h2 className="text-3xl font-bold text-gray-900 mb-8">Batch Processing</h2>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Batch Configuration */}
          <div className="bg-white rounded-lg shadow p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Batch Configuration</h3>
            <form onSubmit={handleBatchProcess} className="space-y-4">
              <div>
                <label className="flex items-center gap-2 mb-3">
                  <input
                    type="checkbox"
                    checked={useGoogleSheets}
                    onChange={(e) => setUseGoogleSheets(e.target.checked)}
                    className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
                  />
                  <span className="text-sm font-medium text-gray-700">
                    Use Google Sheets for URL list
                  </span>
                </label>
              </div>

              {useGoogleSheets ? (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Sheet Range
                  </label>
                  <input
                    type="text"
                    value={sheetRange}
                    onChange={(e) => setSheetRange(e.target.value)}
                    placeholder="Sheet!A:A"
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Specify the range containing URLs (e.g., URLs!A2:A100)
                  </p>
                </div>
              ) : (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    URL List (one per line)
                  </label>
                  <textarea
                    value={urls}
                    onChange={(e) => setUrls(e.target.value)}
                    placeholder="https://example.com/form1&#10;https://example.com/form2&#10;https://example.com/form3"
                    rows={8}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={processing}
                className="w-full px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {processing ? (
                  <>
                    <i className="ri-loader-4-line animate-spin mr-2"></i>
                    Processing Batch...
                  </>
                ) : (
                  <>
                    <i className="ri-stack-line mr-2"></i>
                    Start Batch Processing
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Current Batch Status */}
          <div className="bg-white rounded-lg shadow p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Current Batch</h3>
            {currentBatch ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-600">Status:</span>
                  <span className={`px-2 py-1 rounded text-xs font-medium ${
                    currentBatch.status === 'completed' ? 'bg-green-100 text-green-800' :
                    currentBatch.status === 'failed' ? 'bg-red-100 text-red-800' :
                    'bg-yellow-100 text-yellow-800'
                  }`}>
                    {currentBatch.status}
                  </span>
                </div>
                
                {currentBatch.result && (
                  <>
                    <div className="grid grid-cols-2 gap-4 pt-3 border-t">
                      <div>
                        <p className="text-xs text-gray-600">Total URLs</p>
                        <p className="text-2xl font-bold text-gray-900">{currentBatch.result.total}</p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-600">Processed</p>
                        <p className="text-2xl font-bold text-gray-900">{currentBatch.result.processed}</p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-600">Successful</p>
                        <p className="text-2xl font-bold text-green-600">{currentBatch.result.successful}</p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-600">Failed</p>
                        <p className="text-2xl font-bold text-red-600">{currentBatch.result.failed}</p>
                      </div>
                    </div>
                    
                    {currentBatch.status === 'running' && currentBatch.result.total > 0 && (
                      <div className="pt-3">
                        <div className="flex justify-between text-sm text-gray-600 mb-1">
                          <span>Progress</span>
                          <span>{Math.round((currentBatch.result.processed / currentBatch.result.total) * 100)}%</span>
                        </div>
                        <div className="w-full bg-gray-200 rounded-full h-2">
                          <div 
                            className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                            style={{ width: `${(currentBatch.result.processed / currentBatch.result.total) * 100}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </>
                )}
                
                {currentBatch.error && (
                  <div className="text-sm">
                    <span className="text-red-600">Error:</span>
                    <p className="text-red-800 mt-1">{currentBatch.error}</p>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-gray-500 text-sm">No active batch</p>
            )}
          </div>
        </div>

        {/* Batch History */}
        <div className="mt-8 bg-white rounded-lg shadow">
          <div className="px-6 py-4 border-b border-gray-200">
            <h3 className="text-lg font-semibold text-gray-900">Batch History</h3>
          </div>
          <div className="p-6">
            {batchJobs && batchJobs.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead>
                    <tr>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Started</th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Total</th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Success</th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Failed</th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Duration</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {batchJobs.map((job) => (
                      <tr key={job.id} className="hover:bg-gray-50">
                        <td className="px-4 py-2 text-sm text-gray-900">
                          {new Date(job.started_at).toLocaleString()}
                        </td>
                        <td className="px-4 py-2">
                          <span className={`px-2 py-1 rounded text-xs font-medium ${
                            job.status === 'completed' ? 'bg-green-100 text-green-800' :
                            job.status === 'failed' ? 'bg-red-100 text-red-800' :
                            'bg-yellow-100 text-yellow-800'
                          }`}>
                            {job.status}
                          </span>
                        </td>
                        <td className="px-4 py-2 text-sm text-gray-600">
                          {job.result?.total || '-'}
                        </td>
                        <td className="px-4 py-2 text-sm text-green-600">
                          {job.result?.successful || '-'}
                        </td>
                        <td className="px-4 py-2 text-sm text-red-600">
                          {job.result?.failed || '-'}
                        </td>
                        <td className="px-4 py-2 text-sm text-gray-600">
                          {job.completed_at ? 
                            `${Math.round((new Date(job.completed_at).getTime() - new Date(job.started_at).getTime()) / 1000)}s` : 
                            '-'
                          }
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-gray-500 text-sm">No batch history</p>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
}