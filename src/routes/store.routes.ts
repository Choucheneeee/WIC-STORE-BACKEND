import { Router } from 'express';
import { createStore, mystore, storebyid,selectstoretemplate } from '../controllers/store.controller';
import { authMiddleware } from '../middleware/auth.middleware';


const router = Router();

router.post("/createStore", createStore);
router.get('/mystores', mystore); 
   // get one store for the authenticated user
router.get('/mystore/:id', storebyid);
router.post('/select/:id', authMiddleware, selectstoretemplate);


export default router;