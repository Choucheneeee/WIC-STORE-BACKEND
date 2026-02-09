import { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { db } from '../db';


const JWT_SECRET = "SUPER_SECRET_KEY";


// ✅ REGISTER
export const register = async (req: Request, res: Response) => {
  try {

    const { full_name, email, password, confirmPassword } = req.body;

    // ✅ Validation
    if (!full_name || !email || !password || !confirmPassword) {
      return res.status(400).json({
        message: "All fields are required"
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

    // ✅ Hash password
    const hashedPassword = await bcrypt.hash(password, 12);

    await db.query(
      'INSERT INTO users (full_name, email, password) VALUES (?, ?, ?)',
      [full_name, email, hashedPassword]
    );

    res.status(201).json({
      message: "User created successfully ✅"
    });

  } catch (error: any) {

    if (error.code === 'ER_DUP_ENTRY') {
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

    const [rows]: any = await db.query(
      'SELECT * FROM users WHERE email = ?',
      [email]
    );

    if (rows.length === 0) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    const user = rows[0];

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    const token = jwt.sign(
      { id: user.id },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      message: 'Login successful 🚀',
      token
    });

  } catch {
    res.status(500).json({ message: 'Server error' });
  }
};
