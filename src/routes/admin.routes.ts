import { Router } from 'express';
import {
  getAdmins,
  createAdmin,
  getDashboardStatsHandler,
  getAdminStoresHandler,
  getAdminStoreByIdHandler,
  toggleStoreStatusHandler,
  toggleAdminStatusHandler,
  getAdminUserDetailsHandler,
  createAdminStoreHandler,
  getCategoriesHandler,
  createCategoryHandler,
  updateCategoryHandler,
  deleteCategoryHandler,
} from '../controllers/admin.controller';
import { getAnalyticsHandler } from '../controllers/analytics.controller';
import { auth } from '../middleware/auth.middleware';
import { upload } from '../middleware/upload.middleware';
import { requirePermission } from '../middleware/role.middleware';

const router = Router();

// All /api/admin/* routes require a valid JWT first
router.use(auth);

// ─── Dashboard routes — SUPER_ADMIN only (VIEW_ADMIN_DASHBOARD) ──────────────
router.get('/dashboard/stats',     requirePermission('VIEW_ADMIN_DASHBOARD'), getDashboardStatsHandler);
router.get('/dashboard/analytics', requirePermission('VIEW_ADMIN_DASHBOARD'), getAnalyticsHandler);
router.get('/categories',          requirePermission('VIEW_ADMIN_DASHBOARD'), getCategoriesHandler);
router.post('/categories',         requirePermission('VIEW_ADMIN_DASHBOARD'), createCategoryHandler);
router.put('/categories/:id',      requirePermission('VIEW_ADMIN_DASHBOARD'), updateCategoryHandler);
router.delete('/categories/:id',   requirePermission('VIEW_ADMIN_DASHBOARD'), deleteCategoryHandler);
router.get('/stores',              requirePermission('VIEW_ADMIN_DASHBOARD'), getAdminStoresHandler);
router.post('/stores',             requirePermission('VIEW_ADMIN_DASHBOARD'), createAdminStoreHandler);
router.get('/stores/:id',          requirePermission('VIEW_ADMIN_DASHBOARD'), getAdminStoreByIdHandler);
router.patch('/stores/:id/status', requirePermission('VIEW_ADMIN_DASHBOARD'), toggleStoreStatusHandler);

// ─── Admin management routes — SUPER_ADMIN only (MANAGE_PLATFORM_ADMINS) ─────
router.get('/store-admins',          requirePermission('MANAGE_PLATFORM_ADMINS'), getAdmins);
router.post('/store-admins',         requirePermission('MANAGE_PLATFORM_ADMINS'), upload.single('image'), createAdmin);
router.patch('/users/:id/status',    requirePermission('MANAGE_PLATFORM_ADMINS'), toggleAdminStatusHandler);
router.get('/users/:id/details',     requirePermission('MANAGE_PLATFORM_ADMINS'), getAdminUserDetailsHandler);

export default router;
