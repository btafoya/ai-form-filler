import { Client } from '@googlemaps/google-maps-services-js';
import fetch from 'node-fetch';

export class PlacesSearch {
  constructor(apiKey) {
    this.apiKey = apiKey;
    this.client = new Client({});
    this.searchKeywords = [
      'animal shelter',
      'animal rescue',
      'dog rescue',
      'dog shelter',
      'pet rescue',
      'pet adoption',
      'humane society',
      'SPCA',
      'animal sanctuary',
      'dog adoption center'
    ];
  }

  async searchNearby(location, radius = 50000) {
    // location can be: { lat, lng } or "city, state" string
    const results = new Map(); // Use Map to deduplicate by place_id

    try {
      // Convert string location to coordinates if needed
      let coordinates = location;
      if (typeof location === 'string') {
        coordinates = await this.geocodeLocation(location);
        if (!coordinates) {
          throw new Error(`Could not geocode location: ${location}`);
        }
      }

      // Search for each keyword
      for (const keyword of this.searchKeywords) {
        try {
          const response = await this.client.placesNearby({
            params: {
              location: coordinates,
              radius: radius,
              keyword: keyword,
              type: 'point_of_interest',
              key: this.apiKey
            }
          });

          if (response.data.results) {
            for (const place of response.data.results) {
              // Only add if not already in results (deduplication)
              if (!results.has(place.place_id)) {
                results.set(place.place_id, {
                  placeId: place.place_id,
                  name: place.name,
                  address: place.vicinity || place.formatted_address,
                  location: place.geometry.location,
                  types: place.types,
                  rating: place.rating,
                  userRatingsTotal: place.user_ratings_total,
                  businessStatus: place.business_status,
                  keyword: keyword // Track which keyword found this place
                });
              }
            }
          }
        } catch (error) {
          console.warn(`Error searching for "${keyword}":`, error.message);
          // Continue with other keywords
        }
      }

      // Get additional details for each place
      const detailedResults = [];
      for (const [placeId, basicInfo] of results) {
        const details = await this.getPlaceDetails(placeId);
        detailedResults.push({
          ...basicInfo,
          ...details
        });
      }

      return this.rankResults(detailedResults);
    } catch (error) {
      console.error('Places search error:', error);
      throw error;
    }
  }

  async searchByText(query, location = null) {
    const results = [];
    
    try {
      // Build search queries
      const searchQueries = this.searchKeywords.map(keyword => 
        location ? `${keyword} near ${location}` : keyword
      );

      // Also add the user's query
      if (query) {
        searchQueries.unshift(location ? `${query} near ${location}` : query);
      }

      const uniquePlaces = new Map();

      for (const searchQuery of searchQueries) {
        try {
          const response = await this.client.textSearch({
            params: {
              query: searchQuery,
              key: this.apiKey
            }
          });

          if (response.data.results) {
            for (const place of response.data.results) {
              if (!uniquePlaces.has(place.place_id)) {
                uniquePlaces.set(place.place_id, {
                  placeId: place.place_id,
                  name: place.name,
                  address: place.formatted_address,
                  location: place.geometry.location,
                  types: place.types,
                  rating: place.rating,
                  userRatingsTotal: place.user_ratings_total,
                  businessStatus: place.business_status
                });
              }
            }
          }
        } catch (error) {
          console.warn(`Error with text search "${searchQuery}":`, error.message);
        }
      }

      // Get detailed information
      for (const [placeId, basicInfo] of uniquePlaces) {
        const details = await this.getPlaceDetails(placeId);
        results.push({
          ...basicInfo,
          ...details
        });
      }

      return this.rankResults(results);
    } catch (error) {
      console.error('Text search error:', error);
      throw error;
    }
  }

  async getPlaceDetails(placeId) {
    try {
      const response = await this.client.placeDetails({
        params: {
          place_id: placeId,
          fields: [
            'name',
            'formatted_address',
            'formatted_phone_number',
            'website',
            'url',
            'opening_hours',
            'types',
            'rating',
            'user_ratings_total',
            'business_status'
          ].join(','),
          key: this.apiKey
        }
      });

      if (response.data.result) {
        const result = response.data.result;
        return {
          phone: result.formatted_phone_number,
          website: result.website,
          googleMapsUrl: result.url,
          openingHours: result.opening_hours,
          isOpen: result.opening_hours?.open_now
        };
      }
    } catch (error) {
      console.warn(`Error getting details for place ${placeId}:`, error.message);
    }

    return {};
  }

  async geocodeLocation(address) {
    try {
      const response = await this.client.geocode({
        params: {
          address: address,
          key: this.apiKey
        }
      });

      if (response.data.results && response.data.results.length > 0) {
        return response.data.results[0].geometry.location;
      }
    } catch (error) {
      console.error('Geocoding error:', error);
    }

    return null;
  }

  async findAdoptionForms(shelters) {
    const sheltersWithForms = [];

    for (const shelter of shelters) {
      const forms = await this.discoverFormsOnWebsite(shelter.website);
      
      sheltersWithForms.push({
        ...shelter,
        forms: forms,
        hasAdoptionForm: forms.some(f => 
          f.type === 'adoption' || 
          f.url.toLowerCase().includes('adopt') ||
          f.url.toLowerCase().includes('application')
        ),
        hasFosterForm: forms.some(f => 
          f.type === 'foster' || 
          f.url.toLowerCase().includes('foster')
        ),
        hasVolunteerForm: forms.some(f => 
          f.type === 'volunteer' || 
          f.url.toLowerCase().includes('volunteer')
        ),
        hasFosterForm: forms.some(f => 
          f.type === 'surrender' || 
          f.url.toLowerCase().includes('surrender')
        ),
      });
    }

    return sheltersWithForms;
  }

  async discoverFormsOnWebsite(websiteUrl) {
    if (!websiteUrl) return [];

    const forms = [];
    const formKeywords = [
      'adoption', 'adopt', 'application', 'apply',
      'foster', 'volunteer', 'donate', 'contact',
      'surrender', 'rehome', 'rescue'
    ];

    try {
      // This is a simplified form discovery
      // In production, you'd want to crawl the website properly
      const commonPaths = [
        '/adoption',
        '/adopt',
        '/application',
        '/foster',
        '/volunteer',
        '/forms',
        '/apply',
        '/contact'
      ];

      for (const path of commonPaths) {
        const url = new URL(path, websiteUrl).href;
        
        // Check if the URL is accessible
        try {
          const response = await fetch(url, {
            method: 'HEAD',
            timeout: 5000
          });

          if (response.ok) {
            const formType = this.detectFormType(url);
            forms.push({
              url: url,
              type: formType,
              discovered: new Date().toISOString()
            });
          }
        } catch {
          // URL not accessible, continue
        }
      }
    } catch (error) {
      console.warn(`Error discovering forms for ${websiteUrl}:`, error.message);
    }

    return forms;
  }

  detectFormType(url) {
    const urlLower = url.toLowerCase();
    
    if (urlLower.includes('adopt')) return 'adoption';
    if (urlLower.includes('foster')) return 'foster';
    if (urlLower.includes('volunteer')) return 'volunteer';
    if (urlLower.includes('donate')) return 'donation';
    if (urlLower.includes('surrender') || urlLower.includes('rehome')) return 'surrender';
    if (urlLower.includes('contact')) return 'contact';
    
    return 'general';
  }

  rankResults(results) {
    // Rank results by relevance
    return results.sort((a, b) => {
      // Priority 1: Has website
      const aHasWebsite = a.website ? 1 : 0;
      const bHasWebsite = b.website ? 1 : 0;
      if (aHasWebsite !== bHasWebsite) {
        return bHasWebsite - aHasWebsite;
      }

      // Priority 2: Business status (operational)
      const aOperational = a.businessStatus === 'OPERATIONAL' ? 1 : 0;
      const bOperational = b.businessStatus === 'OPERATIONAL' ? 1 : 0;
      if (aOperational !== bOperational) {
        return bOperational - aOperational;
      }

      // Priority 3: Rating and number of reviews
      const aScore = (a.rating || 0) * Math.log(Math.max(a.userRatingsTotal || 1, 1));
      const bScore = (b.rating || 0) * Math.log(Math.max(b.userRatingsTotal || 1, 1));
      if (aScore !== bScore) {
        return bScore - aScore;
      }

      // Priority 4: Has relevant types
      const relevantTypes = ['animal_shelter', 'pet_store', 'veterinary_care'];
      const aRelevant = a.types?.some(t => relevantTypes.includes(t)) ? 1 : 0;
      const bRelevant = b.types?.some(t => relevantTypes.includes(t)) ? 1 : 0;
      
      return bRelevant - aRelevant;
    });
  }

  formatForSpreadsheet(shelters) {
    return shelters.map(shelter => ({
      name: shelter.name,
      address: shelter.address,
      phone: shelter.phone || '',
      website: shelter.website || '',
      googleMapsUrl: shelter.googleMapsUrl || '',
      rating: shelter.rating || '',
      reviewCount: shelter.userRatingsTotal || 0,
      hasAdoptionForm: shelter.hasAdoptionForm ? 'Yes' : 'No',
      adoptionFormUrl: shelter.forms?.find(f => f.type === 'adoption')?.url || '',
      hasFosterForm: shelter.hasFosterForm ? 'Yes' : 'No',
      fosterFormUrl: shelter.forms?.find(f => f.type === 'foster')?.url || '',
      status: 'discovered',
      discoveredAt: new Date().toISOString(),
      location: `${shelter.location?.lat},${shelter.location?.lng}`
    }));
  }
}