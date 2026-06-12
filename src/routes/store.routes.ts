import { Router } from 'express';
import {
  createStore,
  mystore,
  storebyid,
  selectstoretemplate,
  getstoretemplate,
  getStorefront,
  saveDesign,
  saveLayout,
} from '../controllers/store.controller';
import { auth } from '../middleware/auth.middleware';

const router = Router();

router.post("/createStore", createStore);
router.get('/mystores', mystore);
router.get('/mystore/:id', storebyid);
router.post('/select/:id', selectstoretemplate);
router.get("/:id/template", getstoretemplate);

// Save design (color_config) — auth required
router.patch("/:id/design", auth, saveDesign);
router.put("/:id/design",   auth, saveDesign);

// Save layout (json_config) — auth required
router.patch("/:id/layout", auth, saveLayout);
router.put("/:id/layout",   auth, saveLayout);

// Public storefront endpoint — no auth required
router.get("/:id/storefront", getStorefront);

export default router;
