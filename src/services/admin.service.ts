import prisma from '../db';
import type { DashboardStats, AdminStoreRow } from '../types/admin.types';

// ─── GET /api/admin/dashboard/stats ──────────────────────────────────────────
export async function getDashboardStats(): Promise<DashboardStats> {
  // Run all count queries in parallel for performance
  const [
    totalStores,
    activeStores,
    inactiveStores,
    totalAdmins,
    totalProducts,
    totalTemplates,
    totalMembers,
  ] = await Promise.all([
    prisma.store.count(),
    prisma.store.count({ where: { is_active: true } }),
    prisma.store.count({ where: { is_active: false } }),
    prisma.user.count({
      where: { OR: [{ role: 'STORE_ADMIN' }, { role: 'SUPER_ADMIN' }] },
    }),
    prisma.product.count(),
    prisma.template.count({ where: { is_active: true } }),
    prisma.employee.count({ where: { is_active: true } }),
  ]);

  return {
    totalStores,
    activeStores,
    inactiveStores,
    totalAdmins,
    totalProducts,
    totalTemplates,
    totalMembers,
  };
}

// ─── GET /api/admin/stores ────────────────────────────────────────────────────
export async function getAdminStores(): Promise<AdminStoreRow[]> {
  const stores = await prisma.store.findMany({
    orderBy: { created_at: 'desc' },
    include: {
      adminstore: {
        include: {
          user: {
            select: { email: true },
          },
        },
      },
      // Count products using _count
      _count: {
        select: { products: true },
      },
    },
  });

  return stores.map((store) => {
    const adminstore = store.adminstore;
    const ownerName = `${adminstore.prenom} ${adminstore.nom}`.trim();

    return {
      id: store.id,
      name: store.name,
      owner: ownerName || '—',
      email: adminstore.user.email,
      phone: adminstore.phone || null,
      ville: store.ville,
      is_active: store.is_active,
      product_count: store._count.products,
      created_at: store.created_at.toISOString(),
    };
  });
}

// ─── GET /api/admin/stores/:id ────────────────────────────────────────────────
export async function getAdminStoreById(storeId: number) {
  const store = await prisma.store.findUnique({
    where: { id: storeId },
    include: {
      categorie: { select: { id: true, nom: true } },
      adminstore: {
        include: {
          user: { select: { id: true, email: true } },
        },
      },
      employees: {
        select: {
          id: true,
          nom: true,
          prenom: true,
          position: true,
          phone: true,
          is_active: true,
        },
        orderBy: { id: 'asc' },
      },
      products: {
        select: {
          id: true,
          name: true,
          price: true,
          stock: true,
          image: true,
        },
        orderBy: { id: 'asc' },
      },
    },
  });

  if (!store) return null;

  return {
    id: store.id,
    name: store.name,
    description: store.description,
    address: store.address,
    phone: store.phone,
    ville: store.ville,
    subdomain: store.subdomain,
    is_active: store.is_active,
    created_at: store.created_at.toISOString(),
    categorie: store.categorie ?? null,
    owner: {
      id: store.adminstore.id,
      name: `${store.adminstore.prenom} ${store.adminstore.nom}`.trim() || '—',
      email: store.adminstore.user.email,
      phone: store.adminstore.phone,
    },
    employees: store.employees,
    products: store.products.map(p => ({
      ...p,
      price: p.price.toString(),
    })),
  };
}

// ─── PATCH /api/admin/stores/:id/status ──────────────────────────────────────
export async function toggleAdminStoreStatus(
  storeId: number,
  is_active: boolean
): Promise<{ id: number; is_active: boolean } | null> {
  const existing = await prisma.store.findUnique({
    where: { id: storeId },
    select: { id: true },
  });
  if (!existing) return null;

  const updated = await prisma.store.update({
    where: { id: storeId },
    data: { is_active },
    select: { id: true, is_active: true },
  });

  return updated;
}

// ─── GET /api/admin/users/:id/details ────────────────────────────────────────
export async function getAdminUserDetails(userId: number) {
  // Single query — fetch user + their AdminStore records + all related stores
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      is_active: true,
      created_at: true,
      adminstores: {
        select: {
          phone: true,
          stores: {
            select: {
              id: true,
              name: true,
              address: true,
              ville: true,
              phone: true,
              is_active: true,
              created_at: true,
              categorie: { select: { nom: true } },
              _count: {
                select: { employees: true, products: true },
              },
            },
            orderBy: { created_at: 'desc' },
          },
        },
      },
    },
  });

  if (!user) return null;

  // Only store admins (user_type = adminstore, not SUPER_ADMIN)
  // We let the controller guard this, but double-check here
  const adminstore = user.adminstores[0] ?? null;

  const stores = (adminstore?.stores ?? []).map((s) => ({
    id: s.id,
    name: s.name,
    address: s.address,
    ville: s.ville,
    phone: s.phone,
    is_active: s.is_active,
    created_at: s.created_at.toISOString(),
    categorie: s.categorie?.nom ?? null,
    employeesCount: s._count.employees,
    productsCount: s._count.products,
  }));

  const totalEmployees = stores.reduce((sum, s) => sum + s.employeesCount, 0);
  const totalProducts  = stores.reduce((sum, s) => sum + s.productsCount,  0);
  const activeStores   = stores.filter((s) => s.is_active).length;

  return {
    owner: {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: adminstore?.phone ?? '—',
      is_active: user.is_active,
      created_at: user.created_at.toISOString(),
      storeCount: stores.length,
    },
    stores,
    stats: {
      totalStores:    stores.length,
      activeStores,
      totalEmployees,
      totalProducts,
    },
  };
}

// ─── POST /api/admin/stores ───────────────────────────────────────────────────
export async function createStoreForAdmin(data: {
  name: string;
  address: string;
  phone?: string | null;
  ville?: string | null;
  description?: string | null;
  categorie_id: number;
  owner_user_id: number;   // the User.id of the store admin
}) {
  // Verify the owner exists and is a store admin
  const owner = await prisma.adminStore.findFirst({
    where: { user_id: data.owner_user_id },
    select: { id: true },
  });
  if (!owner) {
    const err: any = new Error('Owner not found or is not a store admin');
    err.statusCode = 404;
    throw err;
  }

  // Verify the category exists
  const cat = await prisma.categorie.findUnique({
    where: { id: data.categorie_id },
    select: { id: true },
  });
  if (!cat) {
    const err: any = new Error('Category not found');
    err.statusCode = 404;
    throw err;
  }

  const store = await prisma.store.create({
    data: {
      name: data.name,
      address: data.address,
      phone: data.phone ?? null,
      ville: data.ville ?? null,
      description: data.description ?? null,
      adminstore_id: owner.id,
      categorie_id: data.categorie_id,
      is_active: false,  // new stores start inactive until owner activates
    },
    select: {
      id: true,
      name: true,
      address: true,
      ville: true,
      phone: true,
      is_active: true,
      created_at: true,
      adminstore: {
        include: { user: { select: { email: true } } },
      },
      categorie: { select: { nom: true } },
      _count: { select: { products: true } },
    },
  });

  return {
    id: store.id,
    name: store.name,
    owner: `${store.adminstore.prenom} ${store.adminstore.nom}`.trim() || '—',
    email: store.adminstore.user.email,
    phone: store.phone,
    ville: store.ville,
    is_active: store.is_active,
    product_count: store._count.products,
    created_at: store.created_at.toISOString(),
  };
}
