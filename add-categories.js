const fs = require('fs');

// Read store.controller.ts
let controller = fs.readFileSync('src/controllers/store.controller.ts', 'utf8');

// Check if already added
if (controller.includes('getStoreCategories')) {
  console.log('✅ Controllers already exist');
  process.exit(0);
}

// Append controllers at the end
const controllers = `

// ─── Store categories ─────────────────────────────────────────────────────
export const getStoreCategories = async (req: AuthRequest, res: Response) => {
  try {
    const storeId = parseInt(req.params.storeId, 10);
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ error: 'Unauthorized' });

    const store = await prisma.store.findFirst({
      where: { id: storeId, adminstore: { user_id: userId } },
    });
    if (!store) return res.status(404).json({ error: 'Store not found' });

    const categories = await prisma.storeCategory.findMany({
      where: { store_id: storeId },
      orderBy: { name: 'asc' },
    });
    return res.json(categories);
  } catch (error) {
    console.error('ERROR getStoreCategories:', error);
    return res.status(500).json({ error: error.message });
  }
};

export const createStoreCategory = async (req: AuthRequest, res: Response) => {
  try {
    const storeId = parseInt(req.params.storeId, 10);
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ error: 'Unauthorized' });

    const { name, description } = req.body;
    if (!name) return res.status(400).json({ error: 'Name is required' });

    const store = await prisma.store.findFirst({
      where: { id: storeId, adminstore: { user_id: userId } },
    });
    if (!store) return res.status(404).json({ error: 'Store not found' });

    const newCategory = await prisma.storeCategory.create({
      data: { name, description: description || '', store_id: storeId },
    });
    return res.status(201).json(newCategory);
  } catch (error) {
    console.error('ERROR createStoreCategory:', error);
    return res.status(500).json({ error: error.message });
  }
};

export const updateStoreCategory = async (req: AuthRequest, res: Response) => {
  try {
    const storeId = parseInt(req.params.storeId, 10);
    const categoryId = parseInt(req.params.categoryId, 10);
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ error: 'Unauthorized' });

    const { name, description } = req.body;
    if (!name) return res.status(400).json({ error: 'Name is required' });

    const store = await prisma.store.findFirst({
      where: { id: storeId, adminstore: { user_id: userId } },
    });
    if (!store) return res.status(404).json({ error: 'Store not found' });

    const existing = await prisma.storeCategory.findFirst({
      where: { id: categoryId, store_id: storeId },
    });
    if (!existing) return res.status(404).json({ error: 'Category not found' });

    const updated = await prisma.storeCategory.update({
      where: { id: categoryId },
      data: { name, description },
    });
    return res.json(updated);
  } catch (error) {
    console.error('ERROR updateStoreCategory:', error);
    return res.status(500).json({ error: error.message });
  }
};

export const deleteStoreCategory = async (req: AuthRequest, res: Response) => {
  try {
    const storeId = parseInt(req.params.storeId, 10);
    const categoryId = parseInt(req.params.categoryId, 10);
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ error: 'Unauthorized' });

    const store = await prisma.store.findFirst({
      where: { id: storeId, adminstore: { user_id: userId } },
    });
    if (!store) return res.status(404).json({ error: 'Store not found' });

    const existing = await prisma.storeCategory.findFirst({
      where: { id: categoryId, store_id: storeId },
    });
    if (!existing) return res.status(404).json({ error: 'Category not found' });

    await prisma.storeCategory.delete({ where: { id: categoryId } });
    return res.status(204).send();
  } catch (error) {
    console.error('ERROR deleteStoreCategory:', error);
    return res.status(500).json({ error: error.message });
  }
};
`;

fs.appendFileSync('src/controllers/store.controller.ts', controllers);
console.log('✅ Controllers added');

// Update routes
let routes = fs.readFileSync('src/routes/store.routes.ts', 'utf8');

// Check if routes already exist
if (routes.includes('stores/:storeId/categories')) {
  console.log('✅ Routes already exist');
  process.exit(0);
}

// Find the last route and insert before export
const importLine = "import {";
const importEnd = "} from '../controllers/store.controller';";
const importRegex = /import\s*\{([^}]*)\}\s*from\s*['"]\.\.\/controllers\/store\.controller['"]/;
const match = routes.match(importRegex);
if (match) {
  const existingImports = match[1];
  const newImports = existingImports + ',\n  getStoreCategories,\n  createStoreCategory,\n  updateStoreCategory,\n  deleteStoreCategory';
  routes = routes.replace(importRegex, `import {${newImports}} from '../controllers/store.controller';`);
}

// Insert routes before export default
const routesToAdd = `
// ─── Store categories ─────────────────────────────────────────────────────
router.get('/stores/:storeId/categories', auth, getStoreCategories);
router.post('/stores/:storeId/categories', auth, createStoreCategory);
router.put('/stores/:storeId/categories/:categoryId', auth, updateStoreCategory);
router.delete('/stores/:storeId/categories/:categoryId', auth, deleteStoreCategory);
`;

const exportIndex = routes.indexOf('export default router');
if (exportIndex !== -1) {
  routes = routes.slice(0, exportIndex) + routesToAdd + '\n' + routes.slice(exportIndex);
}

fs.writeFileSync('src/routes/store.routes.ts', routes);
console.log('✅ Routes added');
