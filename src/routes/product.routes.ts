import { Router } from 'express';
import { createProduct } from '../controllers/product.controller';
import { authMiddleware } from '../middleware/auth.middleware';
import { upload } from '../middleware/upload.middleware';

const router = Router();

// POST /api/stores/:storeId/products
router.post(
  '/stores/:storeId/products',
  authMiddleware,            // verify JWT
  upload.single('image'),  // handle field named 'image' from FormData
  createProduct
);

export default router;