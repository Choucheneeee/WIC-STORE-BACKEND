import { Router } from 'express';

import {
  getPromotions,
  getPromotionById,
  createPromotion,
  updatePromotion,
  deletePromotion,
} from '../controllers/promotion.controller';
import { auth } from '../middleware/auth.middleware';

const router = Router();

router.get('/stores/:storeId/promotions', auth, getPromotions);
router.get('/stores/:storeId/promotions/:id', auth, getPromotionById);
router.post('/stores/:storeId/promotions', auth, createPromotion);
router.put('/stores/:storeId/promotions/:id', auth, updatePromotion);
router.delete('/stores/:storeId/promotions/:id', auth, deletePromotion);

export default router;