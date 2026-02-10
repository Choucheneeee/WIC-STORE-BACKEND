import { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '@prisma/client';

// Simple PrismaClient
const prisma = new PrismaClient();

const JWT_SECRET = process.env.JWT_SECRET || "SUPER_SECRET_KEY";

// ✅ REGISTER
export const register = async (req: Request, res: Response) => {
  try {
    const { email, password, confirmPassword, phone } = req.body;

    // ✅ Validation
    if (!email || !password || !confirmPassword || !phone) {
      return res.status(400).json({
        message: "Email, password, confirmPassword, and phone are required"
      });
    }

    if (password !== confirmPassword) {
      return res.status(400).json({
        message: "Passwords do not match"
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

    // Create user
    const user = await prisma.user.create({
      data: {
        email,
        password: hashedPassword,
        phone,
        user_type: 'adminstore'
      }
    });

    res.status(201).json({
      message: "User created successfully ✅",
      user: {
        id: user.id,
        email: user.email,
        phone: user.phone,
        user_type: user.user_type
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
      message: "Server error"
    });
  }
};

// ✅ LOGIN
export const login = async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;

    // Find user
    const user = await prisma.user.findFirst({
      where: { email }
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

    // Create token
    const token = jwt.sign(
      { 
        id: user.id,
        email: user.email,
        user_type: user.user_type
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
        phone: user.phone,
        user_type: user.user_type
      }
    });

  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ 
      message: 'Server error' 
    });
  }
};