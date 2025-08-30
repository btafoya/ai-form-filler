import type { NextApiRequest, NextApiResponse } from 'next';
import database from '@/lib/database';
import PlacesSearch from '@/lib/services/placesSearch';
import logger from '@/lib/utils/logger';
import { withValidation, schemas } from '@/lib/utils/validation';
import type { ShelterSearchRequest, ShelterSearchResponse, ApiError } from '@/lib/types';

async function shelterSearchHandler(
  req: NextApiRequest,
  res: NextApiResponse<ShelterSearchResponse | ApiError>
) {
  const { location, radius } = req.body as ShelterSearchRequest;

  try {
    logger.info('Starting shelter search', { location, radius });
    
    // Create job
    const jobId = `shelter-search-${Date.now()}`;
    await database.createJob(jobId, 'shelter-search', { location, radius });
    await database.logActivity('search', `Searching for shelters near ${location}`);

    // Initialize PlacesSearch service
    const apiKey = process.env.GOOGLE_PLACES_API_KEY;
    
    // PlacesSearch will try to use service account if no API key provided
    const placesSearch = new PlacesSearch(apiKey);
    
    // Check if we have any authentication method
    if (!apiKey && !process.env.GOOGLE_SERVICE_ACCOUNT_KEY_PATH) {
      logger.error('No Google authentication configured');
      await database.updateJob(jobId, 'failed', null, 'No Google authentication configured');
      return res.status(500).json({ 
        error: 'Google Places API requires either GOOGLE_PLACES_API_KEY or GOOGLE_SERVICE_ACCOUNT_KEY_PATH in .env' 
      });
    }
    
    // Search for shelters
    const shelters = await placesSearch.searchNearby(location, radius || 50000);
    
    // Save shelters to database
    let savedCount = 0;
    for (const shelter of shelters) {
      try {
        await database.saveShelter(shelter);
        savedCount++;
      } catch (error) {
        logger.error('Failed to save shelter', { 
          shelterName: shelter.name,
          error: error instanceof Error ? error.message : 'Unknown error' 
        });
      }
    }

    // Update job status
    await database.updateJob(jobId, 'completed', { 
      found: shelters.length, 
      saved: savedCount 
    });
    
    await database.logActivity('search', `Found ${shelters.length} shelters, saved ${savedCount}`);
    
    logger.info('Shelter search completed', { 
      jobId, 
      found: shelters.length, 
      saved: savedCount 
    });

    res.status(200).json({ 
      jobId,
      count: shelters.length,
      saved: savedCount
    });
  } catch (error) {
    logger.error('Shelter search failed', { error: error instanceof Error ? error.message : 'Unknown error' });
    await database.logActivity('error', `Shelter search failed: ${error}`);
    res.status(500).json({ error: 'Failed to search for shelters' });
  }
}

export default withValidation(schemas.shelterSearch, shelterSearchHandler);