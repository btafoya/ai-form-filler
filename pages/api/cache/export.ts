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
    // Get all cache entries
    const entries = await database.getCacheEntries();
    
    // Create export data
    const exportData = {
      exportDate: new Date().toISOString(),
      version: '1.0',
      entries: entries.map((entry: any) => ({
        key: entry.key,
        type: entry.type,
        data: entry.data,
        created_at: entry.created_at,
        last_accessed: entry.last_accessed,
        hit_count: entry.hit_count
      }))
    };
    
    logger.info('Cache exported', { entryCount: entries.length });
    await database.logActivity('cache', `Exported ${entries.length} cache entries`);
    
    // Set headers for file download
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="cache-export-${Date.now()}.json"`);
    
    res.status(200).json(exportData);
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    logger.error('Failed to export cache', { error: errorMessage });
    res.status(500).json({ error: 'Failed to export cache' });
  }
}