import { Router } from 'express';
import { createtemplate, getTemplateById, getTemplates } from '../controllers/templates.controller';
import { Authprotect } from "../middleware/auth.middleware";


const router = Router();

router.post("/createStore", createtemplate);
router.get('/', getTemplates);
router.get('/:id', getTemplateById);    


export default router;  