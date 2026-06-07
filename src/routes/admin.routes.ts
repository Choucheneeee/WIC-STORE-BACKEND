import { Router } from 'express';
import { getAdmins, createAdmin } from '../controllers/admin.controller';
import { auth } from '../middleware/auth.middleware';
import { upload } from '../middleware/upload.middleware';
import { requirePermission } from '../middleware/role.middleware';

const router = Router();

// All admin routes require authentication and super admin permissions
router.use(auth);
router.use(requirePermission('MANAGE_PLATFORM_ADMINS'));

// GET all admins
router.get('/store-admins', getAdmins);

// POST create new admin with profile image
router.post('/store-admins', upload.single('image'), createAdmin);

export default router;