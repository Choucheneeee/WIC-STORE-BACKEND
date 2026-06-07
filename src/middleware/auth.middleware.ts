import { verifyAndExtract, DecodedUser } from '../utils/auth';

export interface AuthRequest extends Request {
  user?: DecodedUser;
}

export const auth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    return res.status(401).json({ error: 'No token provided' });
  }
  
  const match = authHeader.match(/^Bearer\s+(.+)$/);
  if (!match) {
    return res.status(401).json({ error: 'Invalid token format' });
  }
  
  const token = match[1];
  try {
    const decoded = await verifyAndExtract(token);
    req.user = decoded;
    next();
  } catch (error) {
    return res.status(401).json({ error: 'Invalid token' });
  }
};