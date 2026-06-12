import { Router } from 'express';
import { getProfile, updateProfile, changePassword } from '../controllers/profile.controller';
import { auth } from '../middleware/auth.middleware';

const router = Router();

// All profile routes require authentication
router.get('/me', auth, getProfile);
router.put('/me', auth, updateProfile);
router.put('/change-password', auth, changePassword);

export default router;
