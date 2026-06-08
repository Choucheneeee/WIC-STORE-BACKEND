import { Router } from 'express';
import {
  getAdmins,
  createAdmin,
  getDashboardStatsHandler,
  getAdminStoresHandler,
} from '../controllers/admin.controller';
import { auth } from '../middleware/auth.middleware';
import { upload } from '../middleware/upload.middleware';
import { requirePermission } from '../middleware/role.middleware';

const router = Router();

// All admin routes require authentication and SUPER_ADMIN permission
router.use(auth);
router.use(requirePermission('MANAGE_PLATFORM_ADMINS'));

// ─── Existing routes (untouched) ─────────────────────────────────────────────
router.get('/store-admins', getAdmins);
router.post('/store-admins', upload.single('image'), createAdmin);

// ─── Sprint 4: new routes ─────────────────────────────────────────────────────
// GET /api/admin/dashboard/stats — platform-wide statistics
router.get('/dashboard/stats', getDashboardStatsHandler);

// GET /api/admin/stores — all stores with owner info
router.get('/stores', getAdminStoresHandler);

export default router;
