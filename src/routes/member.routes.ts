import { Router } from 'express';
import { auth } from '../middleware/auth.middleware';
import {
  getMembers,
  createMember,
  updateMember,
  deleteMember,
} from '../controllers/member.controller';

const router = Router();

// All routes require authentication
router.use(auth);

// GET /api/stores/:storeId/members
router.get('/:storeId/members', getMembers);

// POST /api/stores/:storeId/members
router.post('/:storeId/members', createMember);

// PUT /api/stores/:storeId/members/:memberId
router.put('/:storeId/members/:memberId', updateMember);

// DELETE /api/stores/:storeId/members/:memberId
router.delete('/:storeId/members/:memberId', deleteMember);

export default router;