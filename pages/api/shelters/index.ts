import type { NextApiRequest, NextApiResponse } from 'next';
import database from '@/lib/database';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method === 'GET') {
    try {
      const shelters = await database.getShelters(100);
      res.status(200).json(shelters);
    } catch (error) {
      console.error('Shelters API error:', error);
      res.status(500).json({ error: 'Failed to fetch shelters' });
    }
  } else {
    res.status(405).json({ error: 'Method not allowed' });
  }
}