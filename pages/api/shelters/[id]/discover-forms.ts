import type { NextApiRequest, NextApiResponse } from 'next';
import database from '@/lib/database';
import PlacesSearch from '@/lib/services/placesSearch';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { id } = req.query;

  if (!id || typeof id !== 'string') {
    return res.status(400).json({ error: 'Invalid shelter ID' });
  }

  try {
    // Get shelter from database
    const shelters = await database.getShelters(1000);
    const shelter = shelters.find((s: any) => s.id === parseInt(id));
    
    if (!shelter) {
      return res.status(404).json({ error: 'Shelter not found' });
    }

    if (!shelter.website) {
      return res.status(400).json({ error: 'Shelter has no website' });
    }

    // Initialize PlacesSearch service for form discovery
    const apiKey = process.env.GOOGLE_PLACES_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ error: 'Google Places API key not configured' });
    }

    const placesSearch = new PlacesSearch(apiKey);
    
    // Discover forms on shelter website
    const forms = await placesSearch.discoverFormsOnWebsite(shelter.website);
    
    // Update shelter with form URLs
    if (forms.adoptionFormUrl || forms.fosterFormUrl) {
      await database.db?.run(
        `UPDATE shelters_cache SET 
         has_adoption_form = ?, adoption_form_url = ?,
         has_foster_form = ?, foster_form_url = ?
         WHERE id = ?`,
        forms.adoptionFormUrl ? 1 : 0,
        forms.adoptionFormUrl || null,
        forms.fosterFormUrl ? 1 : 0,
        forms.fosterFormUrl || null,
        id
      );
      
      await database.logActivity('discovery', 
        `Found forms for ${shelter.name}: ${forms.adoptionFormUrl ? 'surrender' : ''} ${forms.fosterFormUrl ? 'foster' : ''}`
      );
    }

    res.status(200).json({ 
      shelterName: shelter.name,
      forms
    });
  } catch (error) {
    console.error('Form discovery error:', error);
    res.status(500).json({ error: 'Failed to discover forms' });
  }
}