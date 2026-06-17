import { Response } from 'express';
import prisma from '../db';
import { AuthRequest } from '../middleware/auth.middleware';

// ─── Helper: resolve employee + storeId from JWT user id ─────────────────────
async function getEmployeeRecord(userId: number) {
  const employee = await prisma.employee.findFirst({
    where: { user_id: userId, is_active: true },
    select: {
      id: true,
      nom: true,
      prenom: true,
      position: true,
      phone: true,
      store_id: true,
      store: {
        select: { id: true, name: true, ville: true },
      },
    },
  });
  return employee;
}

// ─── GET /api/employee/me ─────────────────────────────────────────────────────
export const getEmployeeMe = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });

    const employee = await getEmployeeRecord(userId);
    if (!employee) {
      return res.status(404).json({ success: false, message: 'Employee record not found' });
    }

    return res.status(200).json({ success: true, data: employee });
  } catch (error) {
    console.error('getEmployeeMe error:', error);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

// ─── GET /api/employee/dashboard ─────────────────────────────────────────────
export const getEmployeeDashboard = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });

    const employee = await getEmployeeRecord(userId);
    if (!employee) {
      return res.status(404).json({ success: false, message: 'Employee record not found' });
    }

    const storeId = employee.store_id;

    const [totalProducts, inStock, outOfStock] = await Promise.all([
      prisma.product.count({ where: { store_id: storeId } }),
      prisma.product.count({ where: { store_id: storeId, stock: { gt: 0 } } }),
      prisma.product.count({ where: { store_id: storeId, stock: 0 } }),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        employee: {
          id: employee.id,
          name: `${employee.prenom} ${employee.nom}`.trim(),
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

// ─── GET /api/employee/products ───────────────────────────────────────────────
export const getEmployeeProducts = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });

    const employee = await getEmployeeRecord(userId);
    if (!employee) {
      return res.status(404).json({ success: false, message: 'Employee record not found' });
    }

    const products = await prisma.product.findMany({
      where: { store_id: employee.store_id },
      select: {
        id: true,
        name: true,
        description: true,
        price: true,
        stock: true,
        image: true,
        created_at: true,
      },
      orderBy: { name: 'asc' },
    });

    return res.status(200).json({
      success: true,
      data: products.map(p => ({
        ...p,
        price: p.price.toString(),
      })),
    });
  } catch (error) {
    console.error('getEmployeeProducts error:', error);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

// ─── GET /api/employee/products/:id ──────────────────────────────────────────
export const getEmployeeProductById = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });

    const productId = parseInt(
      Array.isArray(req.params.id) ? req.params.id[0] : req.params.id,
      10
    );
    if (isNaN(productId)) {
      return res.status(400).json({ success: false, message: 'Invalid product ID' });
    }

    const employee = await getEmployeeRecord(userId);
    if (!employee) {
      return res.status(404).json({ success: false, message: 'Employee record not found' });
    }

    const product = await prisma.product.findFirst({
      where: {
        id: productId,
        store_id: employee.store_id, // enforce store isolation
      },
      select: {
        id: true,
        name: true,
        description: true,
        price: true,
        stock: true,
        image: true,
        created_at: true,
        store: { select: { id: true, name: true, ville: true } },
      },
    });

    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    return res.status(200).json({
      success: true,
      data: {
        ...product,
        price: product.price.toString(),
      },
    });
  } catch (error) {
    console.error('getEmployeeProductById error:', error);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

// ─── POST /api/employee/products ─────────────────────────────────────────────
// Creates a product for the authenticated employee's own store.
// storeId is resolved server-side — the client never sends it.
export const createEmployeeProduct = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });

    // Resolve employee's store
    const employee = await getEmployeeRecord(userId);
    if (!employee) {
      return res.status(404).json({ success: false, message: 'Employee record not found' });
    }

    const storeId = employee.store_id;
    const { name, price, stock, description } = req.body;
    const imageFile = (req as any).file as Express.Multer.File | undefined;

    // Validation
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

    // Handle optional image
    let imagePath: string | null = null;
    if (imageFile) {
      imagePath = `/uploads/products/${imageFile.filename}`;
    }

    const product = await prisma.product.create({
      data: {
        name: name.trim(),
        price: parsedPrice,
        stock: parsedStock,
        description: description ? String(description).trim() : null,
        image: imagePath,
        store_id: storeId,
      },
    });

    return res.status(201).json({
      success: true,
      message: 'Product created successfully',
      product: {
        id: product.id,
        name: product.name,
        price: product.price.toString(),
        stock: product.stock,
        image: product.image,
        description: product.description,
        store_id: product.store_id,
        created_at: product.created_at,
      },
    });
  } catch (error) {
    console.error('createEmployeeProduct error:', error);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
};
