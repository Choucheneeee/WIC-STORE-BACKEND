import { Response, NextFunction } from 'express';
import { AuthRequest } from './auth.middleware';

/**
 * Guard middleware for /api/employee/* routes.
 * Requires user_type = 'store_employee'.
 * The `auth` middleware must run first (token decoded → req.user populated).
 */
export const requireEmployee = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): void => {
  const user = req.user;

  if (!user) {
    res.status(401).json({ success: false, message: 'Unauthorized' });
    return;
  }

  if (user.user_type !== 'store_employee') {
    res.status(403).json({
      success: false,
      message: 'Access denied. Employee accounts only.',
    });
    return;
  }

  next();
};
