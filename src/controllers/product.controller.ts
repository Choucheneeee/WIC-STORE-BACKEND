import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { canManageStore } from '../utils/storeAccess';
import path from 'path'; 




export const getProductsByID = async (req: Request, res: Response) => {
  const productId = parseInt(req.params.productId as string);



  const products = await (prisma as any).product.findMany({
    where: {
      id: productId
    },
    select: {
      id: true,
      name: true,
      price: true,
      stock: true,
      description: true,
      image: true,
      store_id: true,
      created_at: true,
    }
  });

  res.json(products);
};
export const getProductsByStore = async (req: Request, res: Response) => {
  const storeId = parseInt(req.params.storeId as string);
  const userId = (req as any).user?.id;

  if (!(await canManageStore(userId, storeId))) {
    return res.status(403).json({
      message: 'Access denied'
    });
  }

  const products = await (prisma as any).product.findMany({
    where: {
      store_id: storeId
    },
    select: {
      id: true,
      name: true,
      price: true,
      stock: true,
      description: true,
      image: true,
      store_id: true,
      created_at: true,
    }
  });

  res.json(products);
}

export const prisma = new PrismaClient();
export const createProduct = async (req: Request, res: Response) => {
  try {
    const storeId = parseInt(req.params.storeId as string);
    const { name, price, stock, description } = req.body;
    const userId = (req as any).user?.id; // from auth middleware
    const imageFile = (req as any).file;   // multer single file

    // 1. Validate required fields
    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      return res.status(400).json({ message: 'Product name is required' });
    }
    if (name.length > 255) {
      return res.status(400).json({ message: 'Name must be ≤ 255 characters' });
    }

    const parsedPrice = parseFloat(price as string);
    if (isNaN(parsedPrice) || parsedPrice < 0) {
      return res.status(400).json({ message: 'Price must be a positive number' });
    }

    const parsedStock = parseInt(stock);
    if (isNaN(parsedStock) || parsedStock < 0) {
      return res.status(400).json({ message: 'Stock must be a non-negative integer' });
    }

    // 2. Check store existence
    const store = await prisma.store.findUnique({ where: { id: storeId } });
    if (!store) {
      return res.status(404).json({ message: 'Store not found' });
    }

    // 3. Authorization (user must own the store or be an employee)
    const authorized = await canManageStore(userId, storeId);
    if (!authorized) {
      return res.status(403).json({ message: 'You are not allowed to add products to this store' });
    }

    // 4. Handle image upload (if provided)
    let imagePath: string | null = null;
    if (imageFile) {
      // store relative path for serving static files
      imagePath = `/uploads/products/${imageFile.filename}`;
    }

    // 5. Create product in database
    const product = await (prisma as any).product.create({
      data: {
        name: name.trim(),
        price: parsedPrice,
        stock: parsedStock,
        description: description ? description.trim() : null,
        image: imagePath,
        store_id: storeId,
      },
    });

    // 6. Return created product
    res.status(201).json({
      message: 'Product created successfully',
      product: {
        id: product.id,
        name: product.name,
        price: product.price,
        stock: product.stock,
        image: product.image,
        description: product.description,
        store_id: product.store_id,
        created_at: product.created_at,
      },
    });
  } catch (error) {
    console.error('Create product error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};