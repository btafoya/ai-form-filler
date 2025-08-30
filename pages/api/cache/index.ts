import type { NextApiRequest, NextApiResponse } from 'next';
import database from '@/lib/database';
import logger from '@/lib/utils/logger';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    // Get cache entries from database
    const entries = await database.getCacheEntries();
    
    // Calculate statistics
    const stats = {
      totalEntries: entries.length,
      totalSize: entries.reduce((sum: number, entry: any) => {
        // Estimate size based on JSON stringified data
        const size = entry.data ? JSON.stringify(entry.data).length : 0;
        return sum + size;
      }, 0),
      formSchemas: entries.filter((e: any) => e.type === 'form_schema').length,
      fieldMappings: entries.filter((e: any) => e.type === 'field_mapping').length
    };
    
    // Format entries for display
    const formattedEntries = entries.map((entry: any) => ({
      key: entry.key,
      type: entry.type,
      size: entry.data ? JSON.stringify(entry.data).length : 0,
      created_at: entry.created_at,
      last_accessed: entry.last_accessed,
      hit_count: entry.hit_count || 0
    }));
    
    logger.info('Cache data retrieved', { entryCount: entries.length });
    
    res.status(200).json({
      stats,
      entries: formattedEntries
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    logger.error('Failed to get cache data', { error: errorMessage });
    res.status(500).json({ error: 'Failed to get cache data' });
  }
}