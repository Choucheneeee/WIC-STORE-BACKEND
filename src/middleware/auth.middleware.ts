import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

// Extend Express Request to carry the decoded JWT payload
export interface AuthRequest extends Request {
  user?: {
    id: number;
    email: string;
    user_type: string;
    storeId?: number;
    role?: string;
  };
}

// auth middleware — accepts base Request and casts internally so router.use() is happy
export const auth = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith("Bearer ")) {
    return res.status(401).json({ error: "No token provided" });
  }

  const token = authHeader.substring(7);

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET!) as any;

    // Attach user data including storeId and role for employees
    req.user = {
      id: decoded.id,
      email: decoded.email,
      user_type: decoded.user_type,
      storeId: decoded.storeId,
      role: decoded.role,
    };

    next();
  } catch (error) {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
};

// Middleware to restrict access to adminstore only
export const requireAdminStore = (req: AuthRequest, res: Response, next: NextFunction) => {
  if (req.user?.user_type !== "adminstore") {
    return res.status(403).json({ error: "Admin store access required" });
  }
  next();
};

// Middleware to restrict access to employee only
export const requireEmployee = (req: AuthRequest, res: Response, next: NextFunction) => {
  if (req.user?.user_type !== "store_employee") {
    return res.status(403).json({ error: "Employee access required" });
  }
  next();
};
