import { Router } from 'express';
import { createProduct, getProductsByStore,getProductsByID } from '../controllers/product.controller';
import { auth } from '../middleware/auth.middleware';
import { upload } from '../middleware/upload.middleware';

const router = Router();




router.get(
  '/:productId',
  getProductsByID
);

// POST /api/stores/:storeId/products
router.post(
  '/:storeId/products',            // verify JWT
  upload.single('image'),  // handle field named 'image' from FormData
  createProduct
);

router.get(
  '/:storeId/products',
  getProductsByStore
);

//return one product by id

  

export default router;