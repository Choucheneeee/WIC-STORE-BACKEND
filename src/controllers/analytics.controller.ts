import { Request, Response } from 'express';
import { getAnalytics } from '../services/analytics.service';

// GET /api/admin/dashboard/analytics
export const getAnalyticsHandler = async (req: Request, res: Response) => {
  try {
    const data = await getAnalytics();
    return res.status(200).json({ success: true, data });
  } catch (error) {
    console.error('getAnalytics error:', error);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
};
