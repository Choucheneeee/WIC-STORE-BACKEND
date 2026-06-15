import { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import { PrismaClient } from '@prisma/client';
import { getDashboardStats, getAdminStores, getAdminStoreById, toggleAdminStoreStatus } from '../services/admin.service';

const prisma = new PrismaClient();

// GET all admins (store admins + super admins)
export const getAdmins = async (req: Request, res: Response) => {
  try {
    // Cast to `any` is a temporary workaround: the Prisma client is stale and
    // doesn't yet include `name` / `image` on User. Run `npx prisma generate`.
    const admins = await (prisma.user.findMany as any)({
      where: {
        OR: [
          { role: 'STORE_ADMIN' },
          { role: 'SUPER_ADMIN' },
        ],
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        image: true,
        created_at: true,
      },
      orderBy: { created_at: 'desc' },
    }) as Array<{
      id: number;
      name: string | null;
      email: string;
      role: string;
      image: string | null;
      created_at: Date;
    }>;

    const formatted = admins.map(admin => ({
      id: admin.id,
      name: admin.name,
      email: admin.email,
      store: '—',
      status: 'active',
      grantedAt: admin.created_at.toISOString().split('T')[0],
      image: admin.image,
    }));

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
    const allowedRoles = ['store_admin', 'super_admin'];
    if (!allowedRoles.includes(role)) {
      return res.status(400).json({ message: 'Role must be store_admin or super_admin' });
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

    // Map role to internal values
    let userRole = role === 'super_admin' ? 'SUPER_ADMIN' : 'STORE_ADMIN';
    let userType = role === 'super_admin' ? 'superadmin' : 'adminstore';

    // Create user — cast needed until `npx prisma generate` is run
    const newUser = await (prisma.user.create as any)({
      data: {
        name: name.trim(),
        email,
        password: hashedPassword,
        role: userRole,
        user_type: userType,
        image: imagePath,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        image: true,
        created_at: true,
      },
    }) as {
      id: number;
      name: string | null;
      email: string;
      role: string;
      image: string | null;
      created_at: Date;
    };

    // If store admin, also create an AdminStore record (optional)
    if (role === 'store_admin') {
      // Split name into first/last if needed (or store full name in nom, prenom empty)
      const nameParts = name.trim().split(' ');
      const firstName = nameParts[0];
      const lastName = nameParts.slice(1).join(' ') || '';
      await prisma.adminStore.create({
        data: {
          nom: lastName,
          prenom: firstName,
          phone: '', // placeholder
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
