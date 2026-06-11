/**
 * Public routes — no authentication required.
 * These are called by the Next.js frontend when rendering a store's public page.
 *
 * Dev URL :  GET /api/public/store/:subdomain
 * Prod URL:  the frontend resolves {subdomain}.wicstore.com → same endpoint
 */
import { Router } from 'express';
import { getPublicStore } from '../controllers/store.controller';

const router = Router();

// GET /api/public/store/:subdomain
router.get('/store/:subdomain', getPublicStore);

export default router;
