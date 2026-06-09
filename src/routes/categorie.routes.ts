import { Router } from 'express';
import { getCategorie } from '../controllers/categorie.controller';
import { auth } from '../middleware/auth.middleware';

const router = Router();

// GET /api/categories — public, no auth required
// Used by the "Ajouter Store" form to populate the category dropdown
router.get('/', getCategorie);

// GET /api/categories/stores/:storeId/categories — auth required
// Kept for backward compatibility with any store-scoped usage
router.get('/stores/:storeId/categories', auth, getCategorie);

export default router;