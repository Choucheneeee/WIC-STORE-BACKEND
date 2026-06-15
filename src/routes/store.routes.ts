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
  getSubdomain,
  setSubdomain,
  checkSubdomain,
  getContent,
  updateContent,
  updateStoreSettings,
  updateTempStoreImages,
} from '../controllers/store.controller';
import { auth } from '../middleware/auth.middleware';

const router = Router();

// ─── Existing routes (untouched) ─────────────────────────────────────────────
router.post('/createStore', createStore);
router.get('/mystores', mystore);
router.get('/mystore/:id', storebyid);
router.post('/select/:id', selectstoretemplate);
router.get('/:id/template', getstoretemplate);

// ─── Template / design / layout ──────────────────────────────────────────────
// PUT /api/store/:id/design   — save color/typography/spacing/effects/buttons
router.put('/:id/design', auth, updateDesign);

// PUT /api/store/:id/layout   — save section visibility / json_config
router.put('/:id/layout', auth, updateLayout);

// PUT /api/store/:id/template — swap the active template
router.put('/:id/template', auth, updateTemplate);

// ─── Subdomain ────────────────────────────────────────────────────────────────
// GET  /api/store/check-subdomain?subdomain=foo[&excludeStoreId=3]  — availability check (auth optional but protected)
router.get('/check-subdomain', auth, checkSubdomain);

// GET  /api/store/:id/subdomain  — read current subdomain
router.get('/:id/subdomain', auth, getSubdomain);

// PUT  /api/store/:id/subdomain  — set / change subdomain
router.put('/:id/subdomain', auth, setSubdomain);

// ─── Store content (title, slogan, hero, about, footer, contact) ──────────────
// GET  /api/store/:id/content
router.get('/:id/content', auth, getContent);

// PUT  /api/store/:id/content
router.put('/:id/content', auth, updateContent);

// PUT  /api/store/:id/settings
router.put('/:id/settings', auth, updateStoreSettings);


router.put('/:id/tempstore/images', auth, updateTempStoreImages);



export default router;
