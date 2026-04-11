import { Router } from 'express';
import { createStore, mystore, storebyid } from '../controllers/store.controller';
import { Authprotect } from "../middleware/auth.middleware";


const router = Router();

router.post("/createStore", createStore);
router.get('/mystores', mystore); 
   // get one store for the authenticated user
router.get('/mystore/:id', storebyid);


export default router;