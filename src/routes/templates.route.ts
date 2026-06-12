import { Router } from 'express';
import { createtemplate, getTemplateById, getTemplates, getTempStoreByStoreId } from '../controllers/templates.controller';
import { auth } from '../middleware/auth.middleware';
import { requirePermission } from '../middleware/role.middleware';

const router = Router();

// POST /api/templates/createStore — SUPER_ADMIN only
router.post('/createStore', auth, requirePermission('MANAGE_PLATFORM_ADMINS'), createtemplate);

// GET /api/templates — public (template gallery)
router.get('/', getTemplates);

// GET /api/templates/:id — public (template preview)
router.get('/:id', getTemplateById);

// GET /api/templates/tempstore/:storeId — protected in controller, kept here for reference
router.get('/tempstore/:storeId', getTempStoreByStoreId);

export default router;
