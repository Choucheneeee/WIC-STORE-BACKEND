import { Router } from 'express';
import { createProduct, getProductsByStore } from '../controllers/product.controller';
import { auth } from '../middleware/auth.middleware';
import { upload } from '../middleware/upload.middleware';

const router = Router();

// POST /api/stores/:storeId/products
router.post(
  '/stores/:storeId/products',
  auth,            // verify JWT
  upload.single('image'),  // handle field named 'image' from FormData
  createProduct
);

router.get(
  '/stores/:storeId/products',
  auth,
  getProductsByStore
);

export default router;