import { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import { PrismaClient } from '@prisma/client';
import { getDashboardStats, getAdminStores, getAdminStoreById, toggleAdminStoreStatus, getAdminUserDetails, createStoreForAdmin } from '../services/admin.service';

const prisma = new PrismaClient();

// GET store admins only — SUPER_ADMIN accounts are excluded intentionally.
// Platform admins are managed separately and must not appear in this list.
//
// The correct discriminator is user_type = 'adminstore', NOT the role column.
// The role column in this DB contains legacy/free-text values (MANAGER, ADMIN, USER, etc.)
// that were never normalised to STORE_ADMIN. Using user_type is the only reliable filter.
export const getAdmins = async (req: Request, res: Response) => {
  try {
    const admins = await prisma.user.findMany({
      where: {
        user_type: 'adminstore',   // store owners — the reliable discriminator
        role: { not: 'SUPER_ADMIN' }, // belt-and-suspenders: never expose platform admins
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        image: true,
        is_active: true,
        created_at: true,
        adminstores: {
          select: {
            stores: {
              select: { name: true },
              take: 1,
            },
          },
          take: 1,
        },
      },
      orderBy: { created_at: 'desc' },
    });

    console.log(`[getAdmins] Found ${admins.length} store admin(s). Roles present: ${[...new Set(admins.map(a => a.role))].join(', ')}`);

    const formatted = admins.map(admin => {
      const storeName = admin.adminstores?.[0]?.stores?.[0]?.name ?? '—';
      return {
        id: admin.id,
        name: admin.name,
        email: admin.email,
        role: admin.role,
        store: storeName,
        is_active: admin.is_active,
        status: admin.is_active ? 'active' : 'inactive',
        grantedAt: admin.created_at.toISOString().split('T')[0],
        image: admin.image,
      };
    });

    res.json(formatted);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Failed to fetch admins' });
  }
};

// POST create new admin
export const createAdmin = async (req: Request, res: Response) => {
  try {
    const { name, email, password, role } = req.body;
    const imageFile = (req as any).file;

    // Validation
    if (!name || name.trim().length === 0) {
      return res.status(400).json({ message: 'Full name is required' });
    }
    if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
      return res.status(400).json({ message: 'Valid email is required' });
    }
    if (!password || password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' });
    }
    // Only store_admin can be created through this endpoint.
    // SUPER_ADMIN accounts are seeded separately and must not be created here.
    const allowedRoles = ['store_admin'];
    if (!allowedRoles.includes(role)) {
      return res.status(400).json({ message: 'Role must be store_admin' });
    }

    // Check if email already exists
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return res.status(409).json({ message: 'Email already registered' });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Prepare image path
    let imagePath: string | null = null;
    if (imageFile) {
      imagePath = `/uploads/admins/${imageFile.filename}`;
    }

    const userRole = 'STORE_ADMIN';
    const userType = 'adminstore';

    // Create user
    const newUser = await prisma.user.create({
      data: {
        name: name.trim(),
        email,
        password: hashedPassword,
        role: userRole,
        user_type: userType,
        image: imagePath,
        is_active: true,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        image: true,
        is_active: true,
        created_at: true,
      },
    });

    // Create the AdminStore profile for this store admin
    {
      const nameParts = name.trim().split(' ');
      const firstName = nameParts[0];
      const lastName = nameParts.slice(1).join(' ') || '';
      const { phone: phoneField } = req.body;
      await prisma.adminStore.create({
        data: {
          nom: lastName,
          prenom: firstName,
          phone: (phoneField && String(phoneField).trim()) ? String(phoneField).trim() : '',
          user_id: newUser.id,
        },
      });
    }

    res.status(201).json({
      message: 'Admin created successfully',
      admin: {
        id: newUser.id,
        name: newUser.name,
        email: newUser.email,
        role: newUser.role,
        image: newUser.image,
        is_active: newUser.is_active,
        grantedAt: newUser.created_at.toISOString().split('T')[0],
        status: 'active',
        store: '—',
      }
    });
  } catch (error) {
    console.error('Create admin error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

// ─── GET /api/admin/dashboard/stats ──────────────────────────────────────────
export const getDashboardStatsHandler = async (req: Request, res: Response) => {
  try {
    const stats = await getDashboardStats();
    res.status(200).json({ success: true, data: stats });
  } catch (error) {
    console.error('getDashboardStats error:', error);
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

// ─── GET /api/admin/stores ────────────────────────────────────────────────────
export const getAdminStoresHandler = async (req: Request, res: Response) => {
  try {
    const stores = await getAdminStores();
    res.status(200).json({ success: true, data: stores });
  } catch (error) {
    console.error('getAdminStores error:', error);
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

// ─── GET /api/admin/stores/:id ────────────────────────────────────────────────
export const getAdminStoreByIdHandler = async (req: Request, res: Response) => {
  try {
    const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid store ID' });
    }

    const store = await getAdminStoreById(id);
    if (!store) {
      return res.status(404).json({ success: false, message: 'Store not found' });
    }

    return res.status(200).json({ success: true, data: store });
  } catch (error) {
    console.error('getAdminStoreById error:', error);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

// ─── PATCH /api/admin/stores/:id/status ──────────────────────────────────────
export const toggleStoreStatusHandler = async (req: Request, res: Response) => {
  try {
    const id = parseInt(
      Array.isArray(req.params.id) ? req.params.id[0] : req.params.id,
      10
    );
    if (isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid store ID' });
    }

    const { is_active } = req.body as { is_active: boolean };
    if (typeof is_active !== 'boolean') {
      return res.status(400).json({ success: false, message: 'is_active must be a boolean' });
    }

    const store = await toggleAdminStoreStatus(id, is_active);
    if (!store) {
      return res.status(404).json({ success: false, message: 'Store not found' });
    }

    return res.status(200).json({ success: true, data: store });
  } catch (error) {
    console.error('toggleStoreStatus error:', error);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

// ─── PATCH /api/admin/users/:id/status ───────────────────────────────────────
export const toggleAdminStatusHandler = async (req: Request, res: Response) => {
  try {
    const id = parseInt(
      Array.isArray(req.params.id) ? req.params.id[0] : req.params.id,
      10
    );
    if (isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid user ID' });
    }

    const { is_active } = req.body as { is_active: boolean };
    if (typeof is_active !== 'boolean') {
      return res.status(400).json({ success: false, message: 'is_active must be a boolean' });
    }

    const user = await prisma.user.findUnique({
      where: { id },
      select: { id: true, role: true, user_type: true },
    });
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    // Only store admins (user_type = 'adminstore', not SUPER_ADMIN) may be toggled
    if (user.user_type !== 'adminstore' || user.role === 'SUPER_ADMIN') {
      return res.status(403).json({ success: false, message: 'Cannot modify status of this user' });
    }

    const updated = await prisma.user.update({
      where: { id },
      data: { is_active },
      select: { id: true, is_active: true },
    });

    return res.status(200).json({ success: true, data: updated });
  } catch (error) {
    console.error('toggleAdminStatus error:', error);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

// ─── GET /api/admin/users/:id/details ────────────────────────────────────────
export const getAdminUserDetailsHandler = async (req: Request, res: Response) => {
  try {
    const id = parseInt(
      Array.isArray(req.params.id) ? req.params.id[0] : req.params.id,
      10
    );
    if (isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid user ID' });
    }

    const detail = await getAdminUserDetails(id);
    if (!detail) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    return res.status(200).json({ success: true, data: detail });
  } catch (error) {
    console.error('getAdminUserDetails error:', error);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

// ─── POST /api/admin/stores ───────────────────────────────────────────────────
export const createAdminStoreHandler = async (req: Request, res: Response) => {
  try {
    const { name, address, phone, ville, description, categorie_id, owner_user_id } = req.body as {
      name?: string;
      address?: string;
      phone?: string;
      ville?: string;
      description?: string;
      categorie_id?: number | string;
      owner_user_id?: number | string;
    };

    if (!name || !String(name).trim()) {
      return res.status(400).json({ success: false, message: 'Store name is required' });
    }
    if (!address || !String(address).trim()) {
      return res.status(400).json({ success: false, message: 'Address is required' });
    }
    const catId = parseInt(String(categorie_id), 10);
    if (isNaN(catId)) {
      return res.status(400).json({ success: false, message: 'categorie_id must be a valid number' });
    }
    const ownerId = parseInt(String(owner_user_id), 10);
    if (isNaN(ownerId)) {
      return res.status(400).json({ success: false, message: 'owner_user_id must be a valid number' });
    }

    const store = await createStoreForAdmin({
      name: String(name).trim(),
      address: String(address).trim(),
      phone: phone ? String(phone).trim() : null,
      ville: ville ? String(ville).trim() : null,
      description: description ? String(description).trim() : null,
      categorie_id: catId,
      owner_user_id: ownerId,
    });

    return res.status(201).json({ success: true, data: store });
  } catch (error: any) {
    console.error('createAdminStore error:', error);
    const statusCode = error.statusCode ?? 500;
    const message = statusCode !== 500 ? error.message : 'Internal server error';
    return res.status(statusCode).json({ success: false, message });
  }
};

// ─── GET /api/admin/categories — for store creation form ─────────────────────
export const getCategoriesHandler = async (_req: Request, res: Response) => {
  try {
    const categories = await prisma.categorie.findMany({
      select: { id: true, nom: true, description: true },
      orderBy: { nom: 'asc' },
    });
    return res.status(200).json({ success: true, data: categories });
  } catch (error) {
    console.error('getCategories error:', error);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

// ─── POST /api/admin/categories — create new category ────────────────────────
export const createCategoryHandler = async (req: Request, res: Response) => {
  try {
    const { nom, description } = req.body as { nom?: string; description?: string };

    if (!nom || !String(nom).trim()) {
      return res.status(400).json({ success: false, message: 'Category name is required' });
    }

    const trimmedNom = String(nom).trim();

    // Check for duplicate category name
    const existing = await prisma.categorie.findFirst({
      where: { nom: trimmedNom },
    });

    if (existing) {
      return res.status(409).json({ success: false, message: 'Category with this name already exists' });
    }

    const category = await prisma.categorie.create({
      data: {
        nom: trimmedNom,
        description: description ? String(description).trim() : '',
      },
    });

    return res.status(201).json({ success: true, data: category });
  } catch (error) {
    console.error('createCategory error:', error);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

// ─── PUT /api/admin/categories/:id — update existing category ─────────────────
export const updateCategoryHandler = async (req: Request, res: Response) => {
  try {
    const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid category ID' });
    }

    const { nom, description } = req.body as { nom?: string; description?: string };

    // Check if category exists
    const category = await prisma.categorie.findUnique({
      where: { id },
    });
    if (!category) {
      return res.status(404).json({ success: false, message: 'Category not found' });
    }

    const updateData: any = {};
    if (nom !== undefined) {
      const trimmedNom = String(nom).trim();
      if (!trimmedNom) {
        return res.status(400).json({ success: false, message: 'Category name cannot be empty' });
      }

      // Check for duplicate name with other categories
      const existing = await prisma.categorie.findFirst({
        where: { nom: trimmedNom, NOT: { id } },
      });
      if (existing) {
        return res.status(409).json({ success: false, message: 'Category with this name already exists' });
      }

      updateData.nom = trimmedNom;
    }

    if (description !== undefined) {
      updateData.description = String(description).trim();
    }

    const updated = await prisma.categorie.update({
      where: { id },
      data: updateData,
    });

    return res.status(200).json({ success: true, data: updated });
  } catch (error) {
    console.error('updateCategory error:', error);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

// ─── DELETE /api/admin/categories/:id — delete category (only if unused) ──────
export const deleteCategoryHandler = async (req: Request, res: Response) => {
  try {
    const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid category ID' });
    }

    // Check if category exists
    const category = await prisma.categorie.findUnique({
      where: { id },
    });
    if (!category) {
      return res.status(404).json({ success: false, message: 'Category not found' });
    }

    // Check if category is used by any stores
    const storeCount = await prisma.store.count({
      where: { categorie_id: id },
    });
    if (storeCount > 0) {
      return res.status(409).json({
        success: false,
        message: `Cannot delete category — it's used by ${storeCount} store(s)`,
      });
    }

    await prisma.categorie.delete({
      where: { id },
    });

    return res.status(200).json({ success: true, message: 'Category deleted successfully' });
  } catch (error) {
    console.error('deleteCategory error:', error);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
};
