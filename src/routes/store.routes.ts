import { Router } from 'express';
import { createStore, mystore, storebyid,selectstoretemplate,getstoretemplate } from '../controllers/store.controller';
import { get } from 'node:http';


const router = Router();

router.post("/createStore", createStore);
router.get('/mystores', mystore); 
   // get one store for the authenticated user
router.get('/mystore/:id', storebyid);
router.post('/select/:id', selectstoretemplate);



router.get("/:id/template", getstoretemplate);


export default router;