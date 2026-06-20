import { Request, Response } from 'express';
import prisma from '../db';
import { canManageStore } from '../utils/storeAccess';

interface AuthenticatedRequest extends Request {
  user?: { id: number; email: string; user_type: string; role?: string };
  file?: Express.Multer.File;
}

function parseParam(value: string | string[]): string {
  return Array.isArray(value) ? value[0] : value;
}

// ─── GET /api/product/:productId — public ─────────────────────────────────────
export const getProductsByID = async (req: Request, res: Response) => {
  try {
    const productId = parseInt(parseParam(req.params.productId));
    if (isNaN(productId)) return res.status(400).json({ message: 'Invalid product ID' });

    const products = await prisma.product.findMany({
      where: { id: productId, deleted_at: null },
      select: { id: true, name: true, price: true, stock: true, description: true, image: true, store_id: true, created_at: true },
    });
    res.json(products);
  } catch (error) {
    console.error('Get product by ID error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

// ─── GET /api/product/:storeId/products — protected ──────────────────────────
export const getProductsByStore = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const storeId = parseInt(parseParam(req.params.storeId));
    const userId  = req.user?.id;
    if (isNaN(storeId))  return res.status(400).json({ message: 'Invalid store ID' });
    if (!userId)         return res.status(401).json({ message: 'Unauthorized' });
    if (!(await canManageStore(userId, storeId))) return res.status(403).json({ message: 'Access denied' });

    const products = await prisma.product.findMany({
      where: { store_id: storeId },
      include: { category: true }, // ← include category
      orderBy: { created_at: 'desc' },
    });
    res.json(products);
  } catch (error) {
    console.error('Get products by store error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

// ─── POST /api/product/:storeId/products — protected ─────────────────────────
export const createProduct = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const storeId = parseInt(req.params.storeId as string);
    const { name, price, stock, description,categoryId } = req.body;
    const userId = req.user?.id;    // populated by auth middleware
    const imageFile = req.file;     // populated by multer middleware

    console.log('Received product creation request:',req.body)
    console.log('categoryId received:', categoryId);

    // 1. Guard: auth middleware guarantees userId, but be explicit
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    if (isNaN(storeId)) {
      return res.status(400).json({ message: 'Invalid store ID' });
    }

    // 2. Validate required fields
    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      return res.status(400).json({ message: 'Product name is required' });
    }
    if (name.length > 255) {
      return res.status(400).json({ message: 'Name must be ≤ 255 characters' });
    }

    const parsedPrice = parseFloat(price as string);
    if (isNaN(parsedPrice) || parsedPrice < 0) return res.status(400).json({ message: 'Price must be a positive number' });

    const parsedStock = parseInt(stock as string, 10);
    if (isNaN(parsedStock) || parsedStock < 0) return res.status(400).json({ message: 'Stock must be a non-negative integer' });

    const store = await prisma.store.findUnique({ where: { id: storeId } });
    if (!store) return res.status(404).json({ message: 'Store not found' });


    // 4. Authorization: user must own the store or be an active employee
    const authorized = await canManageStore(userId, storeId);
    if (!authorized) {
      return res.status(403).json({ message: 'You are not allowed to add products to this store' });
    }

    let imagePath: string | null = null;
    if (imageFile) imagePath = `/uploads/products/${imageFile.filename}`;

    const product = await prisma.product.create({
      data: {
        name: name.trim(),
        price: parsedPrice,
        stock: parsedStock,
        description: description ? (description as string).trim() : null,
        image: imagePath,
        store_id: storeId,
        category_id: categoryId ? parseInt(categoryId) : null,
      },
    });

    res.status(201).json({
      message: 'Product created successfully',
      product: { id: product.id, name: product.name, price: product.price, stock: product.stock, image: product.image, description: product.description, store_id: product.store_id, created_at: product.created_at },
    });
  } catch (error) {
    console.error('Create product error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

// ─── DELETE /api/product/:id/soft — soft delete ───────────────────────────────
export const softDeleteProduct = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const productId = parseInt(parseParam(req.params.id));
    const userId    = req.user?.id;
    if (!userId)          return res.status(401).json({ message: 'Unauthorized' });
    if (isNaN(productId)) return res.status(400).json({ message: 'Invalid product ID' });

    const product = await prisma.product.findUnique({ where: { id: productId }, select: { store_id: true, deleted_at: true } });
    if (!product)            return res.status(404).json({ message: 'Product not found' });
    if (product.deleted_at)  return res.status(409).json({ message: 'Product is already in trash' });

    if (!(await canManageStore(userId, product.store_id))) return res.status(403).json({ message: 'Access denied' });

    await prisma.product.update({ where: { id: productId }, data: { deleted_at: new Date() } });
    res.json({ message: 'Product moved to trash successfully' });
  } catch (error) {
    console.error('softDeleteProduct error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

// ─── GET /api/product/trash?storeId=X — list trash ───────────────────────────
export const getTrashProducts = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const storeId = parseInt(parseParam(req.query.storeId as string));
    const userId  = req.user?.id;
    if (!userId)        return res.status(401).json({ message: 'Unauthorized' });
    if (isNaN(storeId)) return res.status(400).json({ message: 'Invalid store ID' });

    if (!(await canManageStore(userId, storeId))) return res.status(403).json({ message: 'Access denied' });

    const products = await prisma.product.findMany({
      where: { store_id: storeId, deleted_at: { not: null } },
      select: { id: true, name: true, price: true, stock: true, description: true, image: true, store_id: true, created_at: true, deleted_at: true },
      orderBy: { deleted_at: 'desc' },
    });
    res.json({ success: true, data: products.map(p => ({ ...p, price: p.price.toString() })) });
  } catch (error) {
    console.error('getTrashProducts error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

// ─── PATCH /api/product/:id/restore — restore from trash ─────────────────────
export const restoreProduct = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const productId = parseInt(parseParam(req.params.id));
    const userId    = req.user?.id;
    if (!userId)          return res.status(401).json({ message: 'Unauthorized' });
    if (isNaN(productId)) return res.status(400).json({ message: 'Invalid product ID' });

    const product = await prisma.product.findUnique({ where: { id: productId }, select: { store_id: true, deleted_at: true } });
    if (!product)             return res.status(404).json({ message: 'Product not found' });
    if (!product.deleted_at)  return res.status(409).json({ message: 'Product is not in trash' });

    if (!(await canManageStore(userId, product.store_id))) return res.status(403).json({ message: 'Access denied' });

    const restored = await prisma.product.update({
      where: { id: productId },
      data: { deleted_at: null },
      select: { id: true, name: true, price: true, stock: true, store_id: true },
    });
    res.json({ success: true, message: 'Product restored successfully', product: { ...restored, price: restored.price.toString() } });
  } catch (error) {
    console.error('restoreProduct error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};
