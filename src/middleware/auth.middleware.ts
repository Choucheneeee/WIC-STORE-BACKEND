import { Request, Response, NextFunction } from 'express';
import { verifyAndExtract, DecodedUser } from '../utils/auth';

// Extend Express Request to carry the decoded JWT payload
export interface AuthRequest extends Request {
  user?: DecodedUser;
}

// auth middleware — accepts base Request and casts internally so router.use() is happy
export const auth = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    res.status(401).json({ error: 'No token provided' });
    return;
  }

  const match = authHeader.match(/^Bearer\s+(.+)$/);
  if (!match) {
    res.status(401).json({ error: 'Invalid token format' });
    return;
  }

  const token = match[1];
  try {
    const decoded = await verifyAndExtract(token);
    // Cast to AuthRequest to attach user — safe because we control this middleware chain
    (req as AuthRequest).user = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid token' });
  }
};
