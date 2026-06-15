import { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '@prisma/client';
import { getUserById, updateUserProfile, changeUserPassword } from '../services/auth.service';
import { AuthenticatedRequest, UpdateProfileBody, ChangePasswordBody } from '../types/auth.types';

const prisma = new PrismaClient();
const JWT_SECRET = process.env.JWT_SECRET || "SUPER_SECRET_KEY";

// ✅ REGISTER
export const register = async (req: Request, res: Response) => {
  try {
    const { email, password, name, prenom, phone } = req.body;

    console.log('Registration data received:', req.body);
    
    // ✅ Validation
    if (!email || !password || !phone) {
      return res.status(400).json({
        message: "Email, password, and phone are required"
      });
    }
    
    if (password.length < 6) {
      return res.status(400).json({
        message: "Password must be at least 6 characters"
      });
    }

    // Check if user already exists
    const existingUser = await prisma.user.findFirst({
      where: { email }
    });

    if (existingUser) {
      return res.status(400).json({
        message: "Email already exists"
      });
    }

    // ✅ Hash password
    const hashedPassword = await bcrypt.hash(password, 12);

    // Create user (NO phone - it's in AdminStore now)
    const user = await prisma.user.create({
      data: {
        email,
        password: hashedPassword,
        user_type: 'adminstore'
      }
    });

    // Create adminstore WITH phone (phone is now here)
    const adminstore = await prisma.adminStore.create({
      data: {
        nom: name,
        prenom: prenom,
        user_id: user.id,
        phone: phone
      }
    });

    // Generate JWT — identical payload to login so all downstream middleware works
    const token = jwt.sign(
      {
        id: user.id,
        email: user.email,
        user_type: user.user_type,
        adminstore: adminstore.id
      },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.status(201).json({
      message: "User created successfully ✅",
      token,
      user: {
        id: user.id,
        email: user.email,
        user_type: user.user_type
      },
      adminstore: {
        id: adminstore.id,
        nom: adminstore.nom,
        prenom: adminstore.prenom,
        phone: adminstore.phone
      }
    });

  } catch (error: any) {
    console.error('Registration error:', error);
    
    if (error.code === 'P2002') {
      return res.status(400).json({
        message: "Email already exists"
      });
    }

    res.status(500).json({
      message: "Server error",
      error: error.message
    });
  }
}; 

// ✅ LOGIN
export const login = async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;

    // Find user with adminstore
    const user = await prisma.user.findFirst({
      where: { email },
        include: {
          adminstores: true
        }
    });

    if (!user) {
      return res.status(401).json({ 
        message: 'Invalid credentials' 
      });
    }

    // Compare password
    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      return res.status(401).json({ 
        message: 'Invalid credentials' 
      });
    }

    // Get adminstore (where phone is now stored)
    const adminstore = user.adminstores && user.adminstores.length > 0 ? user.adminstores[0] : null;

    // Guard: every adminstore user must have an AdminStore record
    if (!adminstore) {
      return res.status(401).json({
        message: 'Account setup incomplete — no store profile found'
      });
    }

    // Create token
    const token = jwt.sign(
      { 
        id: user.id,
        email: user.email,
        user_type: user.user_type,
        role: user.role,
        adminstore: adminstore ? adminstore.id : null
      },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      message: 'Login successful 🚀',
      token,
      user: {
        id: user.id,
        email: user.email,
        user_type: user.user_type
      },
      adminstore: adminstore ? {
        id: adminstore.id,
        nom: adminstore.nom,
        prenom: adminstore.prenom,
        phone: adminstore.phone
      } : null
    });

  } catch (error: any) {
    console.error('Login error:', error);
    res.status(500).json({ 
      message: 'Server error',
      error: error.message 
    });
  }
};

// logout
export const logout = async (req: Request, res: Response) => {
  // Optional: blacklist the token here if you maintain a token store
  res.json({ message: 'Logout successful' });
};

// ─── POST /api/auth/login-admin ───────────────────────────────────────────────
// Platform-admin-only login. Rejects any account that is not SUPER_ADMIN.
// Keeps the admin login surface separate from the store-owner login.
export const loginAdmin = async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    const user = await prisma.user.findFirst({ where: { email } });

    if (!user) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    // Only platform admins may use this endpoint
    if (user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({
        message: 'Access denied. This login is reserved for platform administrators.',
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    const JWT_SECRET_LOCAL = process.env.JWT_SECRET || 'SUPER_SECRET_KEY';
    const token = jwt.sign(
      {
        id: user.id,
        email: user.email,
        user_type: user.user_type,
        role: user.role,
        adminstore: null,
      },
      JWT_SECRET_LOCAL,
      { expiresIn: '7d' }
    );

    return res.json({
      message: 'Login successful',
      token,
      user: {
        id: user.id,
        email: user.email,
        user_type: user.user_type,
        role: user.role,
      },
    });
  } catch (error: any) {
    console.error('loginAdmin error:', error);
    return res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// ─── GET /api/auth/me ─────────────────────────────────────────────────────────
export const getMe = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    const user = await getUserById(userId);

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    return res.status(200).json({ success: true, user });
  } catch (error: any) {
    console.error('getMe error:', error);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

// ─── PUT /api/auth/me ─────────────────────────────────────────────────────────
export const updateMe = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    // Strip any fields that must not be updated through this endpoint
    const { name, prenom, phone, image } = req.body as UpdateProfileBody;

    // Basic validation — at least one field must be provided
    const hasUpdate = [name, prenom, phone, image].some(
      (v) => v !== undefined && v !== null
    );
    if (!hasUpdate) {
      return res.status(400).json({
        success: false,
        message: 'Provide at least one field to update: name, prenom, phone, image',
      });
    }

    // Validate string lengths if provided
    if (name !== undefined && (typeof name !== 'string' || name.trim().length === 0)) {
      return res.status(400).json({ success: false, message: 'name must be a non-empty string' });
    }
    if (prenom !== undefined && (typeof prenom !== 'string' || prenom.trim().length === 0)) {
      return res.status(400).json({ success: false, message: 'prenom must be a non-empty string' });
    }
    if (phone !== undefined && (typeof phone !== 'string' || phone.trim().length === 0)) {
      return res.status(400).json({ success: false, message: 'phone must be a non-empty string' });
    }
    if (image !== undefined && typeof image !== 'string') {
      return res.status(400).json({ success: false, message: 'image must be a string URL' });
    }

    const updatedUser = await updateUserProfile(userId, { name, prenom, phone, image });

    return res.status(200).json({
      success: true,
      message: 'Profile updated successfully',
      user: updatedUser,
    });
  } catch (error: any) {
    console.error('updateMe error:', error);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

// ─── PUT /api/auth/me/password ────────────────────────────────────────────────
export const changePassword = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    const { currentPassword, newPassword } = req.body as ChangePasswordBody;

    // Validate presence
    if (!currentPassword || typeof currentPassword !== 'string') {
      return res.status(400).json({ success: false, message: 'currentPassword is required' });
    }
    if (!newPassword || typeof newPassword !== 'string') {
      return res.status(400).json({ success: false, message: 'newPassword is required' });
    }

    // Delegate all logic to the service
    await changeUserPassword(userId, { currentPassword, newPassword });

    return res.status(200).json({
      success: true,
      message: 'Password updated successfully',
    });
  } catch (error: any) {
    console.error('changePassword error:', error);

    // Surface known service-level errors with their status codes
    const statusCode = error.statusCode ?? 500;
    const message = statusCode !== 500 ? error.message : 'Internal server error';
    return res.status(statusCode).json({ success: false, message });
  }
};

