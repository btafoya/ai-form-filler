import type { NextApiRequest, NextApiResponse } from 'next';
import fs from 'fs';
import path from 'path';
import logger from '@/lib/utils/logger';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const keyFilePath = process.env.GOOGLE_SERVICE_ACCOUNT_KEY_PATH;
    
    if (!keyFilePath) {
      return res.status(404).json({ error: 'Service account not configured' });
    }
    
    const absolutePath = path.isAbsolute(keyFilePath) 
      ? keyFilePath 
      : path.join(process.cwd(), keyFilePath);
    
    // Read the service account JSON file
    const serviceAccountData = JSON.parse(fs.readFileSync(absolutePath, 'utf8'));
    
    logger.info('Service account email retrieved');
    
    res.status(200).json({ 
      email: serviceAccountData.client_email,
      projectId: serviceAccountData.project_id
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    logger.error('Failed to get service account email', { error: errorMessage });
    res.status(500).json({ 
      error: 'Failed to read service account information' 
    });
  }
}