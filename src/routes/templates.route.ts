import { Router } from 'express';
import { createtemplate, getTemplateById, getTemplates,getTempStoreByStoreId } from '../controllers/templates.controller';
import { authMiddleware } from '../middleware/auth.middleware';


const router = Router();

router.post("/createStore", createtemplate);
router.get('/', getTemplates);
router.get('/:id', getTemplateById);    


router.get('/tempstore/:storeId', authMiddleware, getTempStoreByStoreId);
export default router;  