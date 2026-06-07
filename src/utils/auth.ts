import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || "SUPER_SECRET_KEY";

export interface DecodedUser {
  id: number;
  email: string;
  user_type: string;
  role?: string;
  adminstore?: number;
}

export async function verifyAndExtract(token: string): Promise<DecodedUser> {
  const decoded = jwt.verify(token, JWT_SECRET) as DecodedUser;

  // Centralized role extraction: JWT is the single source of truth.
  // Fall back to a default low-privilege role only if missing.
  if (!decoded.role) {
    decoded.role = 'USER';
  }

  return decoded;
}
