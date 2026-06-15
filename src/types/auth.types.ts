import { Request } from 'express';

// ─── JWT payload shape (mirrors utils/auth.ts DecodedUser) ───────────────────
export interface JwtPayload {
  id: number;
  email: string;
  user_type: string;
  role?: string;
  adminstore?: number;
}

// ─── Express Request extended with the authenticated user ────────────────────
export interface AuthenticatedRequest extends Request {
  user?: JwtPayload;
}

// ─── Safe user shape returned to the client (no password) ───────────────────
export interface SafeUser {
  id: number;
  email: string;
  name: string | null;
  prenom: string | null;
  phone: string | null;
  role: string;
  user_type: string;
  image: string | null;
  createdAt: Date;
}

// ─── PUT /api/auth/me request body ──────────────────────────────────────────
export interface UpdateProfileBody {
  name?: string;
  prenom?: string;
  phone?: string;
  image?: string;
}

// ─── PUT /api/auth/me/password request body ─────────────────────────────────
export interface ChangePasswordBody {
  currentPassword: string;
  newPassword: string;
}
