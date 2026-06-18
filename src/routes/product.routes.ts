import { Router } from 'express';
import {
  createProduct,
  getProductsByStore,
  getProductsByID,
  softDeleteProduct,
  getTrashProducts,
  restoreProduct,
} from '../controllers/product.controller';
import { auth } from '../middleware/auth.middleware';
import { upload } from '../middleware/upload.middleware';

const router = Router();

// Public
router.get('/:productId', getProductsByID);

// Protected — store admin / employee
router.get('/trash',                     auth, getTrashProducts);
router.post('/:storeId/products',        auth, upload.single('image'), createProduct);
router.get('/:storeId/products',         auth, getProductsByStore);
router.delete('/:id/soft',               auth, softDeleteProduct);
router.patch('/:id/restore',             auth, restoreProduct);

export default router;
