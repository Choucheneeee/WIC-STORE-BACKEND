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
