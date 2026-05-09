import { Router } from 'express';
import { getMembers } from '../controllers/member.controller';
import { auth } from '../middleware/auth.middleware';

const router = Router();

// GET /api/stores/:storeId/members
router.get('/stores/:storeId/members', auth, getMembers);

export default router;