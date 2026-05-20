import { Router } from 'express';
import { getCategorie } from '../controllers/categorie.controller';
import { auth } from '../middleware/auth.middleware';
const router = Router();

router.get('/stores/:storeId/categories',
  auth,
  getCategorie
);



export default router;