/**
 * Shared TypeScript type definitions
 */

// Database Models
export interface Shelter {
  id: number;
  place_id: string;
  name: string;
  address: string;
  phone?: string;
  website?: string;
  google_maps_url: string;
  rating?: number;
  review_count?: number;
  has_adoption_form: boolean; // Actually surrender form
  adoption_form_url?: string;  // Actually surrender form URL
  has_foster_form: boolean;
  foster_form_url?: string;
  location_lat?: number;
  location_lng?: number;
  discovered_at: string;
}

export interface Job {
  id: string;
  type: 'fill' | 'batch' | 'shelter-search';
  status: 'running' | 'completed' | 'failed';
  url?: string;
  location?: string;
  result?: any;
  error?: string;
  started_at: string;
  completed_at?: string;
}

export interface FormFillResult {
  success: boolean;
  fieldsFilled?: number;
  error?: string;
  mappings?: Record<string, string>;
}

export interface BatchResult {
  total: number;
  processed: number;
  successful: number;
  failed: number;
  urls?: string[];
  currentUrl?: string;
}

export interface ActivityLog {
  id: number;
  type: string;
  message: string;
  data?: any;
  created_at: string;
}

export interface Statistics {
  forms: {
    total: number;
    successful: number;
    total_fields: number;
  };
  shelters: number;
  recentJobs: number;
  cache: {
    totalEntries: number;
  };
}

// API Request/Response Types
export interface ShelterSearchRequest {
  location: string;
  radius?: number; // in meters
}

export interface ShelterSearchResponse {
  jobId: string;
  count: number;
  saved: number;
}

export interface FormFillRequest {
  url: string;
  data?: Record<string, string>;
  useGoogleSheets?: boolean;
}

export interface BatchProcessRequest {
  urls?: string[];
  useGoogleSheets?: boolean;
  sheetRange?: string;
}

export interface StatusResponse {
  status: 'operational' | 'degraded' | 'down';
  services: {
    googleSheets: 'configured' | 'not configured';
    placesApi: 'configured' | 'not configured';
    cache: 'ready' | 'not ready';
  };
  activeJobs: number;
  timestamp: string;
}

// Form-related Types
export interface FormField {
  type: string;
  name?: string;
  id?: string;
  placeholder?: string;
  label?: string;
  required?: boolean;
  autocomplete?: string;
  selector?: string;
}

export interface FormData {
  [key: string]: string;
}

export interface FieldMapping {
  [selector: string]: string;
}

// Google Places API Types
export interface Location {
  lat: number;
  lng: number;
}

export interface PlaceResult {
  place_id: string;
  name: string;
  vicinity?: string;
  formatted_address?: string;
  geometry?: {
    location: Location;
  };
  rating?: number;
  user_ratings_total?: number;
}

export interface PlaceDetails {
  formatted_phone_number?: string;
  website?: string;
  url?: string;
}

// Error Types
export type ApiError = {
  error: string;
  details?: any;
};

// Settings Types
export interface Settings {
  key: string;
  value: string;
  updated_at: string;
}