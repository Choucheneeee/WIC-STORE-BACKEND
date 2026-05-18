import { Router } from 'express';
import { getMembers,addMember } from '../controllers/member.controller';
import { auth } from '../middleware/auth.middleware';

const router = Router();


// POST add member
router.post(
  '/addnewuser',
  addMember
);
// GET members
router.get(
  '/:storeId',
  getMembers
);


// GET /api/stores/:storeId/members
router.get('/stores/:storeId/members', getMembers);

export default router;