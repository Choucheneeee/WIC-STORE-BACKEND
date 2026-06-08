import { Request, Response, NextFunction } from 'express';
import { AuthRequest } from './auth.middleware';
import { hasPermission, PERMISSIONS } from '../utils/rbac';

export const requirePermission = (permission: keyof typeof PERMISSIONS) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    const userRole = (req as AuthRequest).user?.role;

    if (!userRole || !hasPermission(userRole, permission)) {
      res.status(403).json({ message: 'Access denied. Insufficient permissions.' });
      return;
    }

    next();
  };
};

export const requireRole = (roles: string[]) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    const userRole = (req as AuthRequest).user?.role;

    if (!userRole || !roles.includes(userRole)) {
      res.status(403).json({ message: 'Access denied. Insufficient permissions.' });
      return;
    }

    next();
  };
};
