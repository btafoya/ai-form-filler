import type { NextApiRequest, NextApiResponse } from 'next';
import logger from '@/lib/utils/logger';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const sheetId = process.env.GOOGLE_SHEET_ID;
    const serviceAccountPath = process.env.GOOGLE_SERVICE_ACCOUNT_KEY_PATH;
    
    const response = {
      connected: !!(sheetId && serviceAccountPath),
      sheetId: sheetId || null,
      serviceAccountConfigured: !!serviceAccountPath,
      lastSync: null // Could be retrieved from database if we track this
    };
    
    logger.info('Google Sheets status checked', response);
    
    res.status(200).json(response);
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    logger.error('Failed to get sheets status', { error: errorMessage });
    res.status(500).json({ error: 'Failed to get sheets status' });
  }
}