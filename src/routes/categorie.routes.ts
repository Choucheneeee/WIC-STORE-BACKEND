import { Router } from 'express';
import { getCategorie } from '../controllers/categorie.controller';
const router = Router();

router.get('/', getCategorie);



export default router;