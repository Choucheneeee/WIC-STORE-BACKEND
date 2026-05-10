import { Request, Response } from 'express';
import prisma from '../db';
import { canManageStore } from '../utils/storeAccess';
import { PrismaClient } from '@prisma/client';

// Helper to validate promotion dates and values
const validatePromotionData = (data: any) => {
  const { name, type, value, start_date, end_date, applies_to, product_ids, category_ids, usage_limit } = data;
  if (!name || name.trim().length === 0) throw new Error('Name is required');
  if (!['percentage', 'fixed'].includes(type)) throw new Error('Type must be "percentage" or "fixed"');
  const numValue = parseFloat(value);
  if (isNaN(numValue) || numValue < 0) throw new Error('Value must be a positive number');
  if (type === 'percentage' && numValue > 100) throw new Error('Percentage cannot exceed 100');
  if (!start_date || !end_date) throw new Error('Start date and end date are required');
  const start = new Date(start_date);
  const end = new Date(end_date);
  if (isNaN(start.getTime()) || isNaN(end.getTime())) throw new Error('Invalid date format');
  if (start >= end) throw new Error('End date must be after start date');
  if (applies_to === 'specific_products' && (!product_ids || product_ids.length === 0))
    throw new Error('At least one product must be selected');
  if (applies_to === 'specific_categories' && (!category_ids || category_ids.length === 0))
    throw new Error('At least one category must be selected');
  if (usage_limit !== undefined && (usage_limit < 1 || !Number.isInteger(usage_limit)))
    throw new Error('Usage limit must be a positive integer');
  return true;
};

// GET /api/stores/:storeId/promotions
export const getPromotions = async (req: Request, res: Response) => {
  try {
    const storeId = parseInt(req.params.storeId as string);
    const userId = (req as any).user?.id;

    const store = await prisma.store.findUnique({ where: { id: storeId } });
    if (!store) return res.status(404).json({ message: 'Store not found' });

    const authorized = await canManageStore(userId, storeId);
    if (!authorized) return res.status(403).json({ message: 'Access denied' });

    // Pagination
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 100;
    const skip = (page - 1) * limit;

    const where = { store_id: storeId };
    const total = await (prisma as any).promotion.count({ where });

    const promotions = await (prisma as any).promotion.findMany({
      where,
      skip,
      take: limit,
      include: {
        products: { include: { product: { select: { id: true, name: true } } } },
        categories: { include: { category: { select: { id: true, nom: true } } } },
      },
      orderBy: { created_at: 'desc' },
    });

    const formatted = promotions.map(p => ({
      id: p.id,
      name: p.name,
      type: p.type,
      value: p.value,
      applies_to: p.applies_to,
      product_ids: p.products.map(pp => pp.product_id),
      category_ids: p.categories.map(cp => cp.category_id),
      start_date: p.start_date.toISOString(),
      end_date: p.end_date.toISOString(),
      usage_limit: p.usage_limit,
      used_count: p.used_count,
      is_active: p.is_active,
      created_at: p.created_at,
    }));

    if (req.query.page || req.query.limit) {
      return res.json({
        data: formatted,
        pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
      });
    }
    res.json(formatted);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

// GET /api/stores/:storeId/promotions/:id
export const getPromotionById = async (req: Request, res: Response) => {
  try {
    const storeId = parseInt(req.params.storeId as string);
    const promoId = parseInt(req.params.id as string);
    const userId = (req as any).user?.id;

    const authorized = await canManageStore(userId, storeId);
    if (!authorized) return res.status(403).json({ message: 'Access denied' });

    const promotion = await (prisma as any).promotion.findFirst({
      where: { id: promoId, store_id: storeId },
      include: {
        products: { include: { product: { select: { id: true, name: true } } } },
        categories: { include: { category: { select: { id: true, nom: true } } } },
      },
    });
    if (!promotion) return res.status(404).json({ message: 'Promotion not found' });

    res.json({
      id: promotion.id,
      name: promotion.name,
      type: promotion.type,
      value: promotion.value,
      applies_to: promotion.applies_to,
      product_ids: promotion.products.map(p => p.product_id),
      category_ids: promotion.categories.map(c => c.category_id),
      start_date: promotion.start_date.toISOString(),
      end_date: promotion.end_date.toISOString(),
      usage_limit: promotion.usage_limit,
      is_active: promotion.is_active,
    });
  } catch (error) {
    res.status(500).json({ message: 'Internal server error' });
  }
};

// POST /api/stores/:storeId/promotions
export const createPromotion = async (req: Request, res: Response) => {
  try {
    const storeId = parseInt(req.params.storeId as string);
    const userId = (req as any).user?.id;
    const {
      name, type, value, applies_to,
      product_ids, category_ids,
      start_date, end_date,
      usage_limit, is_active,
    } = req.body;

    // Validate
    try {
      validatePromotionData({ name, type, value, start_date, end_date, applies_to, product_ids, category_ids, usage_limit });
    } catch (err: any) {
      return res.status(400).json({ message: err.message });
    }

    const authorized = await canManageStore(userId, storeId);
    if (!authorized) return res.status(403).json({ message: 'Access denied' });

    // Verify products/categories belong to this store if needed
    if (applies_to === 'specific_products' && product_ids.length) {
      const validProducts = await (prisma as any).product.count({
        where: { id: { in: product_ids }, store_id: storeId },
      });
      if (validProducts !== product_ids.length) {
        return res.status(400).json({ message: 'Some products do not belong to this store' });
      }
    }
    if (applies_to === 'specific_categories' && category_ids.length) {
      const validCategories = await prisma.categorie.count({
        where: { id: { in: category_ids }, stores: { some: { id: storeId } } },
      });
      if (validCategories !== category_ids.length) {
        return res.status(400).json({ message: 'Some categories do not belong to this store' });
      }
    }

    // Create promotion with connections
    const promotion = await (prisma as any).promotion.create({
      data: {
        name,
        type,
        value: parseFloat(value),
        applies_to,
        start_date: new Date(start_date),
        end_date: new Date(end_date),
        usage_limit: usage_limit || null,
        is_active: is_active ?? true,
        store_id: storeId,
        products: applies_to === 'specific_products' && product_ids
          ? { create: product_ids.map((pid: number) => ({ product_id: pid })) }
          : undefined,
        categories: applies_to === 'specific_categories' && category_ids
          ? { create: category_ids.map((cid: number) => ({ category_id: cid })) }
          : undefined,
      },
    });

    res.status(201).json({ message: 'Promotion created', promotion });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

// PUT /api/stores/:storeId/promotions/:id
export const updatePromotion = async (req: Request, res: Response) => {
  try {
    const storeId = parseInt(req.params.storeId as string);
    const promoId = parseInt(req.params.id as string);
    const userId = (req as any).user?.id;
    const {
      name, type, value, applies_to,
      product_ids, category_ids,
      start_date, end_date,
      usage_limit, is_active,
    } = req.body;

    try {
      validatePromotionData({ name, type, value, start_date, end_date, applies_to, product_ids, category_ids, usage_limit });
    } catch (err: any) {
      return res.status(400).json({ message: err.message });
    }

    const authorized = await canManageStore(userId, storeId);
    if (!authorized) return res.status(403).json({ message: 'Access denied' });

    const existing = await (prisma as any).promotion.findFirst({
      where: { id: promoId, store_id: storeId },
    });
    if (!existing) return res.status(404).json({ message: 'Promotion not found' });

    // Update in transaction to replace pivot relations
    await prisma.$transaction(async (tx) => {
      // Remove old relations
      await tx.productPromotion.deleteMany({ where: { promotion_id: promoId } });
      await tx.categoryPromotion.deleteMany({ where: { promotion_id: promoId } });

      // Update promotion
      await tx.promotion.update({
        where: { id: promoId },
        data: {
          name,
          type,
          value: parseFloat(value),
          applies_to,
          start_date: new Date(start_date),
          end_date: new Date(end_date),
          usage_limit: usage_limit || null,
          is_active: is_active ?? true,
          products: applies_to === 'specific_products' && product_ids
            ? { create: product_ids.map((pid: number) => ({ product_id: pid })) }
            : undefined,
          categories: applies_to === 'specific_categories' && category_ids
            ? { create: category_ids.map((cid: number) => ({ category_id: cid })) }
            : undefined,
        },
      });
    });

    res.json({ message: 'Promotion updated' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

// DELETE /api/stores/:storeId/promotions/:id
export const deletePromotion = async (req: Request, res: Response) => {
  try {
    const storeId = parseInt(req.params.storeId as string);
    const promoId = parseInt(req.params.id as string);
    const userId = (req as any).user?.id;

    const authorized = await canManageStore(userId, storeId);
    if (!authorized) return res.status(403).json({ message: 'Access denied' });

    const promotion = await (prisma as any).promotion.findFirst({
      where: { id: promoId, store_id: storeId },
    });
    if (!promotion) return res.status(404). json({ message: 'Promotion not found' });

    await (prisma as any).promotion.delete({ where: { id: promoId } });
    res.json({ message: 'Promotion deleted' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Internal server error' });
  }
};