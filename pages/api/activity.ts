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
    const activities = await database.getActivityLog(20);
    res.status(200).json(activities);
  } catch (error) {
    console.error('Activity API error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}