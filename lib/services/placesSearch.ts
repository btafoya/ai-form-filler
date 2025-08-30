import axios from 'axios';
import { chromium } from 'playwright';
import { google } from 'googleapis';
import path from 'path';

interface Location {
  lat: number;
  lng: number;
}

interface Shelter {
  placeId: string;
  name: string;
  address: string;
  phone?: string;
  website?: string;
  googleMapsUrl: string;
  rating?: number;
  reviewCount?: number;
  hasAdoptionForm?: boolean;
  adoptionFormUrl?: string;
  hasFosterForm?: boolean;
  fosterFormUrl?: string;
  location?: Location;
}

interface FormDiscoveryResult {
  adoptionFormUrl?: string;
  fosterFormUrl?: string;
}

class PlacesSearch {
  private apiKey: string | null = null;
  private auth: any = null;
  private baseUrl = 'https://maps.googleapis.com/maps/api/place';
  private useServiceAccount = false;

  constructor(apiKey?: string) {
    if (apiKey) {
      this.apiKey = apiKey;
    } else {
      // Try to use service account if no API key provided
      this.initializeServiceAccount();
    }
  }

  private async initializeServiceAccount() {
    try {
      const keyFilePath = process.env.GOOGLE_SERVICE_ACCOUNT_KEY_PATH;
      if (keyFilePath) {
        const absolutePath = path.isAbsolute(keyFilePath) 
          ? keyFilePath 
          : path.join(process.cwd(), keyFilePath);

        const auth = new google.auth.GoogleAuth({
          keyFile: absolutePath,
          scopes: ['https://www.googleapis.com/auth/places']
        });

        this.auth = await auth.getClient();
        this.useServiceAccount = true;
        
        // Get access token for Places API
        const accessToken = await this.auth.getAccessToken();
        if (accessToken?.token) {
          this.apiKey = accessToken.token;
        }
      }
    } catch (error) {
      console.error('Failed to initialize service account for Places API:', error);
      console.log('Note: Google Places API typically requires an API key. Service account support is limited.');
    }
  }

  async searchNearby(location: string, radius: number = 50000): Promise<Shelter[]> {
    const keywords = [
      'animal shelter',
      'dog rescue',
      'pet adoption',
      'animal rescue',
      'humane society',
      'SPCA'
    ];

    const allShelters: Shelter[] = [];
    const seenPlaceIds = new Set<string>();

    for (const keyword of keywords) {
      try {
        const results = await this.searchByKeyword(location, keyword, radius);
        
        for (const place of results) {
          if (!seenPlaceIds.has(place.place_id)) {
            seenPlaceIds.add(place.place_id);
            
            // Get detailed information
            const details = await this.getPlaceDetails(place.place_id);
            
            const shelter: Shelter = {
              placeId: place.place_id,
              name: place.name,
              address: place.vicinity || place.formatted_address || '',
              phone: details?.formatted_phone_number,
              website: details?.website,
              googleMapsUrl: details?.url || `https://maps.google.com/?q=place_id:${place.place_id}`,
              rating: place.rating,
              reviewCount: place.user_ratings_total,
              location: place.geometry?.location
            };

            // Try to find adoption forms if website exists
            if (shelter.website) {
              const forms = await this.discoverFormsOnWebsite(shelter.website);
              shelter.hasAdoptionForm = !!forms.adoptionFormUrl;
              shelter.adoptionFormUrl = forms.adoptionFormUrl;
              shelter.hasFosterForm = !!forms.fosterFormUrl;
              shelter.fosterFormUrl = forms.fosterFormUrl;
            }

            allShelters.push(shelter);
          }
        }
      } catch (error) {
        console.error(`Failed to search for ${keyword}:`, error);
      }
    }

    return allShelters;
  }

  private async searchByKeyword(location: string, keyword: string, radius: number): Promise<any[]> {
    // First, geocode the location
    const coords = await this.geocodeLocation(location);
    if (!coords) {
      throw new Error('Failed to geocode location');
    }

    const url = `${this.baseUrl}/nearbysearch/json`;
    const params = {
      location: `${coords.lat},${coords.lng}`,
      radius: radius.toString(),
      keyword,
      key: this.apiKey
    };

    try {
      const response = await axios.get(url, { params });
      return response.data.results || [];
    } catch (error) {
      console.error('Places API error:', error);
      return [];
    }
  }

  private async geocodeLocation(address: string): Promise<Location | null> {
    const url = 'https://maps.googleapis.com/maps/api/geocode/json';
    const params = {
      address,
      key: this.apiKey
    };

    try {
      const response = await axios.get(url, { params });
      const results = response.data.results;
      
      if (results && results.length > 0) {
        return results[0].geometry.location;
      }
    } catch (error) {
      console.error('Geocoding error:', error);
    }

    return null;
  }

  private async getPlaceDetails(placeId: string): Promise<any> {
    const url = `${this.baseUrl}/details/json`;
    const params = {
      place_id: placeId,
      fields: 'formatted_phone_number,website,url',
      key: this.apiKey
    };

    try {
      const response = await axios.get(url, { params });
      return response.data.result;
    } catch (error) {
      console.error('Place details error:', error);
      return null;
    }
  }

  async discoverFormsOnWebsite(websiteUrl: string): Promise<FormDiscoveryResult> {
    const browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();
    const result: FormDiscoveryResult = {};

    try {
      // Reduced timeout and more lenient wait condition for better performance
      await page.goto(websiteUrl, { waitUntil: 'domcontentloaded', timeout: 10000 });

      // Look for surrender-related links
      const surrenderLinks = await page.$$eval('a', links => 
        links
          .filter(link => {
            const text = link.textContent?.toLowerCase() || '';
            const href = link.href?.toLowerCase() || '';
            return text.includes('surrender') || href.includes('surrender') || 
                   text.includes('relinquish') || href.includes('relinquish') ||
                   text.includes('give up') || text.includes('rehome') ||
                   text.includes('owner release') || text.includes('intake');
          })
          .map(link => link.href)
      );

      if (surrenderLinks.length > 0) {
        result.adoptionFormUrl = surrenderLinks[0]; // Using adoptionFormUrl field for surrender forms
      }

      // Also look for foster-related links as secondary option
      const fosterLinks = await page.$$eval('a', links => 
        links
          .filter(link => {
            const text = link.textContent?.toLowerCase() || '';
            const href = link.href?.toLowerCase() || '';
            return text.includes('foster') || href.includes('foster');
          })
          .map(link => link.href)
      );

      if (fosterLinks.length > 0) {
        result.fosterFormUrl = fosterLinks[0];
      }
    } catch (error) {
      console.error('Form discovery error:', error);
    } finally {
      await browser.close();
    }

    return result;
  }

  formatForSpreadsheet(shelters: Shelter[]): any[][] {
    const headers = [
      'Name',
      'Address',
      'Phone',
      'Website',
      'Google Maps',
      'Rating',
      'Reviews',
      'Has Adoption Form',
      'Adoption Form URL',
      'Has Foster Form',
      'Foster Form URL'
    ];

    const rows = shelters.map(shelter => [
      shelter.name,
      shelter.address,
      shelter.phone || '',
      shelter.website || '',
      shelter.googleMapsUrl,
      shelter.rating || '',
      shelter.reviewCount || '',
      shelter.hasAdoptionForm ? 'Yes' : 'No',
      shelter.adoptionFormUrl || '',
      shelter.hasFosterForm ? 'Yes' : 'No',
      shelter.fosterFormUrl || ''
    ]);

    return [headers, ...rows];
  }
}

export default PlacesSearch;