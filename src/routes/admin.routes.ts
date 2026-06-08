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

// All /api/admin/* routes require a valid JWT first
router.use(auth);

// ─── Dashboard routes — SUPER_ADMIN only (VIEW_ADMIN_DASHBOARD) ──────────────
// GET /api/admin/dashboard/stats
router.get(
  '/dashboard/stats',
  requirePermission('VIEW_ADMIN_DASHBOARD'),
  getDashboardStatsHandler
);

// GET /api/admin/stores
router.get(
  '/stores',
  requirePermission('VIEW_ADMIN_DASHBOARD'),
  getAdminStoresHandler
);

// ─── Admin management routes — SUPER_ADMIN only (MANAGE_PLATFORM_ADMINS) ─────
// GET /api/admin/store-admins
router.get(
  '/store-admins',
  requirePermission('MANAGE_PLATFORM_ADMINS'),
  getAdmins
);

// POST /api/admin/store-admins
router.post(
  '/store-admins',
  requirePermission('MANAGE_PLATFORM_ADMINS'),
  upload.single('image'),
  createAdmin
);

export default router;
