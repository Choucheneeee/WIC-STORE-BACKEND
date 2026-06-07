import { Response, NextFunction } from "express";
import { AuthRequest } from "./auth.middleware";
import { hasPermission, PERMISSIONS } from "../utils/rbac";

export const requirePermission = (permission: keyof typeof PERMISSIONS) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    const userRole = req.user?.role;

    if (!userRole || !hasPermission(userRole, permission)) {
      return res.status(403).json({
        message: "Access denied. Insufficient permissions.",
      });
    }

    next();
  };
};

export const requireRole = (roles: string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    
    const userRole = req.user?.role;

    if (!userRole || !roles.includes(userRole)) {
      return res.status(403).json({
        message: "Access denied. Insufficient permissions.",
      });
    }

    next();
  };
};
