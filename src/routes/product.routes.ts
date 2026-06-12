import { Router } from 'express';
import { createProduct, getProductsByStore, getProductsByID } from '../controllers/product.controller';
import { auth } from '../middleware/auth.middleware';
import { upload } from '../middleware/upload.middleware';

const router = Router();

// GET /api/product/:productId — public, no auth required
router.get('/:productId', getProductsByID);

// POST /api/product/:storeId/products — auth required before multer processes the file
router.post('/:storeId/products', auth, upload.single('image'), createProduct);

// GET /api/product/:storeId/products — auth required
router.get('/:storeId/products', auth, getProductsByStore);

export default router;
