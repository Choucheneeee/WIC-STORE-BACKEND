import { Router } from 'express';
import { login, register, logout, getMe, updateMe, changePassword } from '../controllers/auth.controller';
import { auth } from '../middleware/auth.middleware';

const router = Router();

// ─── Public routes ────────────────────────────────────────────────────────────
router.post('/register', register);
router.post('/login', login);
router.post('/logout', logout);

// ─── Protected routes (JWT required) ─────────────────────────────────────────
router.get('/me', auth, getMe);
router.put('/me', auth, updateMe);
router.put('/me/password', auth, changePassword);

export default router;
