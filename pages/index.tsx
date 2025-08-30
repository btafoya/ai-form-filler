import React, { useEffect, useState } from 'react';
import Layout from '@/components/Layout';
import useSWR from 'swr';

const fetcher = (url: string) => fetch(url).then((res) => res.json());

interface Stats {
  activeJobs: number;
  formsFilled: number;
  sheltersFound: number;
  cacheSize: number;
}

interface Activity {
  id: number;
  type: string;
  message: string;
  created_at: string;
}

export default function Dashboard() {
  const [stats, setStats] = useState<Stats>({
    activeJobs: 0,
    formsFilled: 0,
    sheltersFound: 0,
    cacheSize: 0,
  });

  const { data: statusData } = useSWR('/api/status', fetcher, { refreshInterval: 5000 });
  const { data: statsData } = useSWR('/api/statistics', fetcher, { refreshInterval: 10000 });
  const { data: activities } = useSWR<Activity[]>('/api/activity', fetcher, { refreshInterval: 5000 });

  useEffect(() => {
    if (statusData) {
      setStats(prev => ({ ...prev, activeJobs: statusData.activeJobs || 0 }));
    }
  }, [statusData]);

  useEffect(() => {
    if (statsData) {
      setStats(prev => ({
        ...prev,
        formsFilled: statsData.forms?.successful || 0,
        sheltersFound: statsData.shelters || 0,
        cacheSize: statsData.cache?.totalEntries || 0,
      }));
    }
  }, [statsData]);

  return (
    <Layout title="Dashboard - AI Form Filler">
      <div className="p-8">
        <h2 className="text-3xl font-bold text-gray-900 mb-8">Dashboard</h2>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Active Jobs</p>
                <p className="text-2xl font-bold text-gray-900">{stats.activeJobs}</p>
              </div>
              <i className="ri-loader-4-line text-3xl text-blue-500"></i>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Forms Filled</p>
                <p className="text-2xl font-bold text-gray-900">{stats.formsFilled}</p>
              </div>
              <i className="ri-file-check-line text-3xl text-green-500"></i>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Shelters Found</p>
                <p className="text-2xl font-bold text-gray-900">{stats.sheltersFound}</p>
              </div>
              <i className="ri-home-heart-line text-3xl text-purple-500"></i>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Cache Size</p>
                <p className="text-2xl font-bold text-gray-900">{stats.cacheSize}</p>
              </div>
              <i className="ri-database-2-line text-3xl text-orange-500"></i>
            </div>
          </div>
        </div>

        {/* Recent Activity */}
        <div className="bg-white rounded-lg shadow">
          <div className="px-6 py-4 border-b border-gray-200">
            <h3 className="text-lg font-semibold text-gray-900">Recent Activity</h3>
          </div>
          <div className="p-6">
            <div className="space-y-3 max-h-96 overflow-y-auto">
              {activities && activities.length > 0 ? (
                activities.map((activity) => (
                  <div key={activity.id} className="flex items-start gap-3 p-3 bg-gray-50 rounded-lg">
                    <i className={`ri-${getActivityIcon(activity.type)} text-lg ${getActivityColor(activity.type)}`}></i>
                    <div className="flex-1">
                      <p className="text-sm font-medium text-gray-900">{activity.message}</p>
                      <p className="text-xs text-gray-500">
                        {new Date(activity.created_at).toLocaleString()}
                      </p>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-gray-500 text-sm">No recent activity</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}

function getActivityIcon(type: string): string {
  const icons: Record<string, string> = {
    search: 'search-line',
    fill: 'file-edit-line',
    batch: 'stack-line',
    error: 'error-warning-line',
    success: 'checkbox-circle-line',
  };
  return icons[type] || 'information-line';
}

function getActivityColor(type: string): string {
  const colors: Record<string, string> = {
    error: 'text-red-500',
    success: 'text-green-500',
    search: 'text-blue-500',
    fill: 'text-purple-500',
    batch: 'text-orange-500',
  };
  return colors[type] || 'text-gray-500';
}