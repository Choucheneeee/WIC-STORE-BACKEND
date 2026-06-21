import { Response } from 'express';
import prisma from '../db';
import { AuthRequest } from '../middleware/auth.middleware';

// ─── Helper: get all active employee records for a user ───────────────────────
async function getAllEmployeeStores(userId: number) {
  console.log('DEBUG getAllEmployeeStores: called with userId:', userId);
  const records = await prisma.employee.findMany({
    where: { user_id: userId, is_active: true },
    select: {
      id: true,
      nom: true,
      prenom: true,
      position: true,
      phone: true,
      store_id: true,
      store: { select: { id: true, name: true, ville: true, is_active: true } },
    },
    orderBy: { id: 'asc' },
  });
  console.log('DEBUG getAllEmployeeStores: prisma query returned:', records);
  return records;
}

// ─── Helper: resolve the active employee record for a given store ─────────────
// storeId comes from the request (query param or header).
// If omitted and the employee belongs to exactly one store, that store is used.
// Returns null if the employee has no access to the requested store.
async function resolveEmployeeStore(
  userId: number,
  storeId?: number
): Promise<{
  id: number;
  nom: string;
  prenom: string;
  position: string | null;
  phone: string | null;
  store_id: number;
  store: { id: number; name: string; ville: string | null };
} | null> {
  console.log('DEBUG resolveEmployeeStore: called with userId:', userId, 'and storeId:', storeId);
  
  const records = await getAllEmployeeStores(userId);
  console.log('DEBUG resolveEmployeeStore: getAllEmployeeStores returned:', records);
  
  if (records.length === 0) return null;

  if (storeId) {
    const found = records.find(r => r.store_id === storeId) ?? null;
    console.log('DEBUG resolveEmployeeStore: looking for storeId', storeId, 'found:', found);
    return found;
  }

  // No storeId provided — auto-select if only one option
  if (records.length === 1) {
    console.log('DEBUG resolveEmployeeStore: only one store, returning:', records[0]);
    return records[0];
  }

  // Multiple stores, no selection → caller must handle
  console.log('DEBUG resolveEmployeeStore: multiple stores, no selection, returning null');
  return null;
}

// ─── Helper: parse storeId from query or header ───────────────────────────────
function parseStoreId(req: AuthRequest): number | undefined {
  const raw = (req.query.storeId as string) || (req.headers['x-store-id'] as string);
  if (!raw) return undefined;
  const n = parseInt(raw, 10);
  return isNaN(n) ? undefined : n;
}

// ─── GET /api/employee/stores ─────────────────────────────────────────────────
// Returns all stores the authenticated employee has access to.
export const getEmployeeStores = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });

    const records = await getAllEmployeeStores(userId);
    if (records.length === 0) {
      return res.status(404).json({ success: false, message: 'No active store assignments found' });
    }

    const stores = records.map(r => ({
      employeeId: r.id,
      storeId:    r.store_id,
      name:       r.store.name,
      ville:      r.store.ville,
      is_active:  r.store.is_active,
      position:   r.position,
    }));

    return res.status(200).json({ success: true, data: stores });
  } catch (error) {
    console.error('getEmployeeStores error:', error);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

// ─── GET /api/employee/me ─────────────────────────────────────────────────────
export const getEmployeeMe = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });

    const records = await getAllEmployeeStores(userId);
    if (records.length === 0) {
      return res.status(404).json({ success: false, message: 'Employee record not found' });
    }

    return res.status(200).json({ success: true, data: records });
  } catch (error) {
    console.error('getEmployeeMe error:', error);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

// ─── GET /api/employee/dashboard?storeId=X ────────────────────────────────────
export const getEmployeeDashboard = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });

    const storeId = parseStoreId(req);
    const employee = await resolveEmployeeStore(userId, storeId);

    if (!employee) {
      const records = await getAllEmployeeStores(userId);
      if (records.length > 1) {
        // Multiple stores, none selected — tell the frontend to show the picker
        return res.status(200).json({
          success: true,
          requiresStoreSelection: true,
          data: null,
        });
      }
      return res.status(404).json({ success: false, message: 'Employee record not found' });
    }

    const sid = employee.store_id;
    const [totalProducts, inStock, outOfStock] = await Promise.all([
      prisma.product.count({ where: { store_id: sid, deleted_at: null } }),
      prisma.product.count({ where: { store_id: sid, deleted_at: null, stock: { gt: 0 } } }),
      prisma.product.count({ where: { store_id: sid, deleted_at: null, stock: 0 } }),
    ]);

    return res.status(200).json({
      success: true,
      requiresStoreSelection: false,
      data: {
        employee: {
          id:       employee.id,
          name:     `${employee.prenom} ${employee.nom}`.trim(),
          position: employee.position,
        },
        store: employee.store,
        stats: { totalProducts, inStock, outOfStock },
      },
    });
  } catch (error) {
    console.error('getEmployeeDashboard error:', error);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

// ─── GET /api/employee/products?storeId=X ─────────────────────────────────────
export const getEmployeeProducts = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });

    const storeId = parseStoreId(req);
    const employee = await resolveEmployeeStore(userId, storeId);
    if (!employee) {
      return res.status(400).json({
        success: false,
        message: 'Store selection required. Pass ?storeId=X',
      });
    }

    const products = await prisma.product.findMany({
      where: { store_id: employee.store_id, deleted_at: null },  // exclude soft-deleted
      select: {
        id: true, name: true, description: true,
        price: true, stock: true, image: true, created_at: true,
      },
      orderBy: { name: 'asc' },
    });

    return res.status(200).json({
      success: true,
      data: products.map(p => ({ ...p, price: p.price.toString() })),
    });
  } catch (error) {
    console.error('getEmployeeProducts error:', error);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

// ─── GET /api/employee/products/:id?storeId=X ─────────────────────────────────
export const getEmployeeProductById = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });

    const productId = parseInt(
      Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10
    );
    if (isNaN(productId)) {
      return res.status(400).json({ success: false, message: 'Invalid product ID' });
    }

    const storeId = parseStoreId(req);
    const employee = await resolveEmployeeStore(userId, storeId);
    if (!employee) {
      return res.status(400).json({
        success: false,
        message: 'Store selection required. Pass ?storeId=X',
      });
    }

    const product = await prisma.product.findFirst({
      where: { id: productId, store_id: employee.store_id, deleted_at: null },
      select: {
        id: true, name: true, description: true, price: true,
        stock: true, image: true, created_at: true,
        store: { select: { id: true, name: true, ville: true } },
      },
    });

    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    return res.status(200).json({
      success: true,
      data: { ...product, price: product.price.toString() },
    });
  } catch (error) {
    console.error('getEmployeeProductById error:', error);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

// ─── POST /api/employee/products?storeId=X ────────────────────────────────────
export const createEmployeeProduct = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });

    const storeId = parseStoreId(req);
    const employee = await resolveEmployeeStore(userId, storeId);
    if (!employee) {
      return res.status(400).json({
        success: false,
        message: 'Store selection required. Pass ?storeId=X',
      });
    }

    const { name, price, stock, description } = req.body;
    const imageFile = (req as any).file as Express.Multer.File | undefined;

    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      return res.status(400).json({ success: false, message: 'Product name is required' });
    }
    const parsedPrice = parseFloat(price as string);
    if (isNaN(parsedPrice) || parsedPrice < 0) {
      return res.status(400).json({ success: false, message: 'Price must be a positive number' });
    }
    const parsedStock = parseInt(stock as string, 10);
    if (isNaN(parsedStock) || parsedStock < 0) {
      return res.status(400).json({ success: false, message: 'Stock must be a non-negative integer' });
    }

    let imagePath: string | null = null;
    if (imageFile) imagePath = `/uploads/products/${imageFile.filename}`;

    const product = await prisma.product.create({
      data: {
        name: name.trim(),
        price: parsedPrice,
        stock: parsedStock,
        description: description ? String(description).trim() : null,
        image: imagePath,
        store_id: employee.store_id,
      },
    });

    return res.status(201).json({
      success: true,
      message: 'Product created successfully',
      product: {
        id: product.id, name: product.name,
        price: product.price.toString(), stock: product.stock,
        image: product.image, description: product.description,
        store_id: product.store_id, created_at: product.created_at,
      },
    });
  } catch (error) {
    console.error('createEmployeeProduct error:', error);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

// ─── DELETE /api/employee/products/:id — soft-delete ─────────────────────────
export const softDeleteEmployeeProduct = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });

    const productId = parseInt(
      Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10
    );
    if (isNaN(productId)) return res.status(400).json({ success: false, message: 'Invalid product ID' });

    const storeId = parseStoreId(req);
    const employee = await resolveEmployeeStore(userId, storeId);
    if (!employee) return res.status(400).json({ success: false, message: 'Store selection required. Pass ?storeId=X' });

    const product = await prisma.product.findFirst({
      where: { id: productId, store_id: employee.store_id },
      select: { id: true, deleted_at: true },
    });
    if (!product)           return res.status(404).json({ success: false, message: 'Product not found' });
    if (product.deleted_at) return res.status(409).json({ success: false, message: 'Product is already in trash' });

    await prisma.product.update({ where: { id: productId }, data: { deleted_at: new Date() } });
    return res.status(200).json({ success: true, message: 'Product moved to trash' });
  } catch (error) {
    console.error('softDeleteEmployeeProduct error:', error);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

// ─── GET /api/employee/products/trash?storeId=X ───────────────────────────────
export const getEmployeeTrash = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });

    const storeId = parseStoreId(req);
    const employee = await resolveEmployeeStore(userId, storeId);
    if (!employee) return res.status(400).json({ success: false, message: 'Store selection required. Pass ?storeId=X' });

    const products = await prisma.product.findMany({
      where: { store_id: employee.store_id, deleted_at: { not: null } },
      select: { id: true, name: true, price: true, stock: true, image: true, description: true, deleted_at: true, created_at: true },
      orderBy: { deleted_at: 'desc' },
    });

    return res.status(200).json({
      success: true,
      data: products.map(p => ({ ...p, price: p.price.toString() })),
    });
  } catch (error) {
    console.error('getEmployeeTrash error:', error);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

// ─── GET /api/employee/products/stats?storeId=X ───────────────────────────────
export const getEmployeeProductStats = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });

    const storeId = parseStoreId(req);
    const employee = await resolveEmployeeStore(userId, storeId);
    if (!employee) return res.status(400).json({ success: false, message: 'Store selection required. Pass ?storeId=X' });

    // Get products created per day for the last 30 days
    const products = await prisma.product.findMany({
      where: {
        store_id: employee.store_id,
        deleted_at: null,
      },
      select: { created_at: true },
      orderBy: { created_at: 'asc' },
    });

    // Group by date (YYYY-MM-DD)
    const statsMap: Record<string, number> = {};
    for (const p of products) {
      const dateKey = p.created_at.toISOString().split('T')[0];
      statsMap[dateKey] = (statsMap[dateKey] || 0) + 1;
    }

    // Convert to array for chart
    const stats = Object.entries(statsMap).map(([date, count]) => ({
      date,
      productsCreated: count,
    }));

    return res.status(200).json({
      success: true,
      data: stats,
    });
  } catch (error) {
    console.error('getEmployeeProductStats error:', error);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

// ─── PATCH /api/employee/products/:id/restore?storeId=X ──────────────────────
export const restoreEmployeeProduct = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });

    const productId = parseInt(
      Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10
    );
    if (isNaN(productId)) return res.status(400).json({ success: false, message: 'Invalid product ID' });

    const storeId = parseStoreId(req);
    const employee = await resolveEmployeeStore(userId, storeId);
    if (!employee) return res.status(400).json({ success: false, message: 'Store selection required. Pass ?storeId=X' });

    const product = await prisma.product.findFirst({
      where: { id: productId, store_id: employee.store_id },
      select: { id: true, deleted_at: true },
    });
    if (!product)            return res.status(404).json({ success: false, message: 'Product not found' });
    if (!product.deleted_at) return res.status(409).json({ success: false, message: 'Product is not in trash' });

    await prisma.product.update({ where: { id: productId }, data: { deleted_at: null } });
    return res.status(200).json({ success: true, message: 'Product restored successfully' });
  } catch (error) {
    console.error('restoreEmployeeProduct error:', error);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

// ─── GET /api/employee/categories?storeId=X ─────────────────────────────────────
export const getEmployeeCategories = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });

    const storeId = parseStoreId(req);
    const employee = await resolveEmployeeStore(userId, storeId);
    if (!employee) {
      return res.status(400).json({
        success: false,
        message: 'Store selection required. Pass ?storeId=X',
      });
    }

    const categories = await prisma.storeCategory.findMany({
      where: { store_id: employee.store_id },
      orderBy: { name: 'asc' },
    });

    return res.status(200).json(categories);
  } catch (error) {
    console.error('getEmployeeCategories error:', error);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

// ─── POST /api/employee/categories?storeId=X ───────────────────────────────────
export const createEmployeeCategory = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    console.log('DEBUG createEmployeeCategory: userId:', userId);
    if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });

    const storeId = parseStoreId(req);
    console.log('DEBUG createEmployeeCategory: storeId:', storeId);
    
    const employee = await resolveEmployeeStore(userId, storeId);
    console.log('DEBUG createEmployeeCategory: resolveEmployeeStore result:', employee);
    
    if (!employee) {
      return res.status(400).json({
        success: false,
        message: 'Store selection required. Pass ?storeId=X',
      });
    }

    const { name, description } = req.body;
    if (!name) return res.status(400).json({ error: 'Name is required' });

    const newCategory = await prisma.storeCategory.create({
      data: {
        name,
        description: description || '',
        store_id: employee.store_id,
      },
    });

    return res.status(201).json(newCategory);
  } catch (error) {
    console.error('createEmployeeCategory error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

// ─── PUT /api/employee/categories/:categoryId?storeId=X ─────────────────────────
export const updateEmployeeCategory = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });

    const categoryId = parseInt(
      Array.isArray(req.params.categoryId) ? req.params.categoryId[0] : req.params.categoryId, 10
    );
    if (isNaN(categoryId)) {
      return res.status(400).json({ error: 'Invalid category ID' });
    }

    const storeId = parseStoreId(req);
    const employee = await resolveEmployeeStore(userId, storeId);
    if (!employee) {
      return res.status(400).json({
        success: false,
        message: 'Store selection required. Pass ?storeId=X',
      });
    }

    const { name, description } = req.body;
    if (!name) return res.status(400).json({ error: 'Name is required' });

    const existing = await prisma.storeCategory.findFirst({
      where: { id: categoryId, store_id: employee.store_id },
    });
    if (!existing) return res.status(404).json({ error: 'Category not found' });

    const updated = await prisma.storeCategory.update({
      where: { id: categoryId },
      data: { name, description: description || '' },
    });

    return res.status(200).json(updated);
  } catch (error) {
    console.error('updateEmployeeCategory error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

// ─── DELETE /api/employee/categories/:categoryId?storeId=X ─────────────────────
export const deleteEmployeeCategory = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });

    const categoryId = parseInt(
      Array.isArray(req.params.categoryId) ? req.params.categoryId[0] : req.params.categoryId, 10
    );
    if (isNaN(categoryId)) {
      return res.status(400).json({ error: 'Invalid category ID' });
    }

    const storeId = parseStoreId(req);
    const employee = await resolveEmployeeStore(userId, storeId);
    if (!employee) {
      return res.status(400).json({
        success: false,
        message: 'Store selection required. Pass ?storeId=X',
      });
    }

    const existing = await prisma.storeCategory.findFirst({
      where: { id: categoryId, store_id: employee.store_id },
    });
    if (!existing) return res.status(404).json({ error: 'Category not found' });

    await prisma.storeCategory.delete({ where: { id: categoryId } });
    return res.status(204).send();
  } catch (error) {
    console.error('deleteEmployeeCategory error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};
