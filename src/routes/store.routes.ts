import { Router } from 'express';
import {
  createStore,
  mystore,
  storebyid,
  selectstoretemplate,
  getstoretemplate,
  updateDesign,
  updateLayout,
  updateTemplate,
} from '../controllers/store.controller';
import { auth } from '../middleware/auth.middleware';

const router = Router();

// ─── Existing routes (untouched) ─────────────────────────────────────────────
router.post('/createStore', createStore);
router.get('/mystores', mystore);
router.get('/mystore/:id', storebyid);
router.post('/select/:id', selectstoretemplate);
router.get('/:id/template', getstoretemplate);

// ─── Sprint 3: new routes ─────────────────────────────────────────────────────
// PUT /api/store/:id/design   — save color/typography/spacing/effects/buttons
router.put('/:id/design', auth, updateDesign);

// PUT /api/store/:id/layout   — save section visibility / json_config
router.put('/:id/layout', auth, updateLayout);

// PUT /api/store/:id/template — swap the active template
router.put('/:id/template', auth, updateTemplate);

export default router;
