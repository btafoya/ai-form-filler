import type { NextApiRequest, NextApiResponse } from 'next';
import database from '@/lib/database';
import logger from '@/lib/utils/logger';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { all, keys } = req.body;

  try {
    let cleared = 0;
    
    if (all) {
      // Clear all cache entries
      cleared = await database.clearAllCache();
      logger.info('All cache cleared', { cleared });
      await database.logActivity('cache', `Cleared all cache entries (${cleared} items)`);
    } else if (keys && Array.isArray(keys)) {
      // Clear specific cache entries
      for (const key of keys) {
        const result = await database.clearCacheEntry(key);
        if (result) cleared++;
      }
      logger.info('Selected cache cleared', { cleared, requested: keys.length });
      await database.logActivity('cache', `Cleared ${cleared} cache entries`);
    } else {
      return res.status(400).json({ error: 'Invalid request. Specify "all" or "keys"' });
    }
    
    res.status(200).json({
      success: true,
      cleared
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    logger.error('Failed to clear cache', { error: errorMessage });
    res.status(500).json({ error: 'Failed to clear cache' });
  }
}