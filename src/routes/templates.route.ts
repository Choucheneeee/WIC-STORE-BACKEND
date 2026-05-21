import { Router } from 'express';
import { createtemplate, getTemplateById, getTemplates,getTempStoreByStoreId } from '../controllers/templates.controller';
import { auth } from '../middleware/auth.middleware';


const router = Router();

router.post("/createStore", createtemplate);
router.get('/', getTemplates);
router.get('/:id', getTemplateById);    


router.get('/tempstore/:storeId', auth, getTempStoreByStoreId);
export default router;  