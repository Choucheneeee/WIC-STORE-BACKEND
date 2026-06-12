import { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '@prisma/client';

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
    const adminstore = user.adminstores[0];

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
        adminstore:adminstore.id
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

