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
    const { type, limit = '10' } = req.query;
    const jobs = await database.getRecentJobs(parseInt(limit as string));
    
    // Filter by type if specified
    const filteredJobs = type 
      ? jobs.filter(job => job.type === type)
      : jobs;

    res.status(200).json(filteredJobs);
  } catch (error) {
    console.error('Jobs API error:', error);
    res.status(500).json({ error: 'Failed to fetch jobs' });
  }
}