import type { NextApiRequest, NextApiResponse } from 'next';
import database from '@/lib/database';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const jobs = await database.getRecentJobs(100);
    const activeJobs = jobs.filter(job => job.status === 'running').length;

    res.status(200).json({
      status: 'operational',
      services: {
        googleSheets: process.env.GOOGLE_SHEET_ID ? 'configured' : 'not configured',
        placesApi: process.env.GOOGLE_PLACES_API_KEY ? 'configured' : 'not configured',
        cache: 'ready'
      },
      activeJobs,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('Status API error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}