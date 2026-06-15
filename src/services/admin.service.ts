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
