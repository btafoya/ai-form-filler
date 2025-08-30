import React, { useState } from 'react';
import Layout from '@/components/Layout';
import Link from 'next/link';
import useSWR from 'swr';

const fetcher = (url: string) => fetch(url).then((res) => res.json());

interface Shelter {
  id: number;
  place_id: string;
  name: string;
  address: string;
  phone: string;
  website: string;
  google_maps_url: string;
  rating: number;
  review_count: number;
  has_adoption_form: boolean;
  adoption_form_url: string;
  has_foster_form: boolean;
  foster_form_url: string;
}

export default function Shelters() {
  const [searching, setSearching] = useState(false);
  const [location, setLocation] = useState('');
  const [radius, setRadius] = useState(25); // Default to 25 miles
  const [searchMessage, setSearchMessage] = useState('');

  const { data: shelters, error, mutate } = useSWR<Shelter[]>('/api/shelters', fetcher);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!location.trim()) return;

    setSearching(true);
    setSearchMessage('Searching for shelters...');

    try {
      const response = await fetch('/api/shelters/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ location, radius: radius * 1609.34 }) // Convert miles to meters
      });

      const result = await response.json();
      
      if (response.ok) {
        setSearchMessage(`Found ${result.count} shelters!`);
        mutate(); // Refresh the shelters list
      } else {
        setSearchMessage(`Error: ${result.error}`);
      }
    } catch (error) {
      setSearchMessage('Failed to search for shelters');
    } finally {
      setSearching(false);
    }
  };

  const handleDiscoverForms = async (shelterId: number) => {
    try {
      const response = await fetch(`/api/shelters/${shelterId}/discover-forms`, {
        method: 'POST'
      });
      
      if (response.ok) {
        mutate(); // Refresh to show updated form URLs
      }
    } catch (error) {
      console.error('Failed to discover forms:', error);
    }
  };

  return (
    <Layout title="Shelter Search - AI Form Filler">
      <div className="p-8">
        <h2 className="text-3xl font-bold text-gray-900 mb-8">Shelter Search</h2>

        {/* Search Form */}
        <div className="bg-white rounded-lg shadow p-6 mb-8">
          <form onSubmit={handleSearch} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Location
                </label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Enter city or address"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Radius (miles)
                </label>
                <input
                  type="number"
                  value={radius}
                  onChange={(e) => setRadius(Number(e.target.value))}
                  min="1"
                  max="50"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
            <div className="flex items-center gap-4">
              <button
                type="submit"
                disabled={searching}
                className="px-6 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {searching ? (
                  <>
                    <i className="ri-loader-4-line animate-spin mr-2"></i>
                    Searching...
                  </>
                ) : (
                  <>
                    <i className="ri-search-line mr-2"></i>
                    Search Shelters
                  </>
                )}
              </button>
              {searchMessage && (
                <span className="text-sm text-gray-600">{searchMessage}</span>
              )}
            </div>
          </form>
        </div>

        {/* Shelters List */}
        <div className="bg-white rounded-lg shadow">
          <div className="px-6 py-4 border-b border-gray-200">
            <h3 className="text-lg font-semibold text-gray-900">
              Found Shelters ({shelters?.length || 0})
            </h3>
          </div>
          <div className="p-6">
            {error && (
              <div className="text-red-600">Failed to load shelters</div>
            )}
            {shelters && shelters.length === 0 && (
              <div className="text-gray-500">No shelters found. Try searching for your area.</div>
            )}
            {shelters && shelters.length > 0 && (
              <div className="space-y-4">
                {shelters.map((shelter) => (
                  <div key={shelter.id} className="border rounded-lg p-4 hover:bg-gray-50">
                    <div className="flex justify-between items-start">
                      <div className="flex-1">
                        <h4 className="text-lg font-medium text-gray-900">{shelter.name}</h4>
                        <p className="text-sm text-gray-600 mt-1">{shelter.address}</p>
                        <div className="flex gap-4 mt-2 text-sm">
                          {shelter.phone && (
                            <span className="text-gray-600">
                              <i className="ri-phone-line mr-1"></i>
                              {shelter.phone}
                            </span>
                          )}
                          {shelter.rating > 0 && (
                            <span className="text-gray-600">
                              <i className="ri-star-line mr-1"></i>
                              {shelter.rating} ({shelter.review_count} reviews)
                            </span>
                          )}
                        </div>
                        <div className="flex gap-2 mt-3">
                          {shelter.website && (
                            <a
                              href={shelter.website}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-blue-600 hover:text-blue-800 text-sm"
                            >
                              <i className="ri-global-line mr-1"></i>
                              Website
                            </a>
                          )}
                          {shelter.google_maps_url && (
                            <a
                              href={shelter.google_maps_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-blue-600 hover:text-blue-800 text-sm"
                            >
                              <i className="ri-map-pin-line mr-1"></i>
                              Google Maps
                            </a>
                          )}
                        </div>
                      </div>
                      <div className="ml-4">
                        <div className="space-y-2">
                          {shelter.has_adoption_form ? (
                            <>
                              <a
                                href={shelter.adoption_form_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="block px-3 py-1 bg-red-100 text-red-800 rounded text-sm"
                              >
                                <i className="ri-file-warning-line mr-1"></i>
                                Surrender Form
                              </a>
                              <Link
                                href={`/fill?url=${encodeURIComponent(shelter.adoption_form_url)}&shelter=${encodeURIComponent(shelter.name)}`}
                                className="block px-3 py-1 bg-green-100 text-green-800 rounded text-sm hover:bg-green-200 text-center"
                              >
                                <i className="ri-file-edit-line mr-1"></i>
                                Fill Surrender Form
                              </Link>
                            </>
                          ) : (
                            <button
                              onClick={() => handleDiscoverForms(shelter.id)}
                              className="block px-3 py-1 bg-gray-100 text-gray-700 rounded text-sm hover:bg-gray-200"
                            >
                              <i className="ri-search-line mr-1"></i>
                              Find Forms
                            </button>
                          )}
                          {shelter.has_foster_form && (
                            <>
                              <a
                                href={shelter.foster_form_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="block px-3 py-1 bg-blue-100 text-blue-800 rounded text-sm"
                              >
                                <i className="ri-heart-line mr-1"></i>
                                Foster Form
                              </a>
                              <Link
                                href={`/fill?url=${encodeURIComponent(shelter.foster_form_url)}&shelter=${encodeURIComponent(shelter.name)}`}
                                className="block px-3 py-1 bg-green-100 text-green-800 rounded text-sm hover:bg-green-200 text-center"
                              >
                                <i className="ri-file-edit-line mr-1"></i>
                                Fill Foster Form
                              </Link>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
}