import { Router } from 'express';
import {
  createStore,
  mystore,
  storebyid,
  selectstoretemplate,
  getstoretemplate,
  getStorefront,
} from '../controllers/store.controller';

const router = Router();

router.post("/createStore", createStore);
router.get('/mystores', mystore);
router.get('/mystore/:id', storebyid);
router.post('/select/:id', selectstoretemplate);
router.get("/:id/template", getstoretemplate);

// Public storefront endpoint — no auth required
router.get("/:id/storefront", getStorefront);

export default router;