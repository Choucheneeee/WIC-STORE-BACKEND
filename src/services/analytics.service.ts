import prisma from '../db';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface MonthlyPoint {
  month: string;   // "Jan 2026"
  count: number;
}

export interface TopStore {
  id: number;
  name: string;
  owner: string;
  product_count: number;
  is_active: boolean;
}

export interface AnalyticsData {
  storesGrowth: MonthlyPoint[];
  usersGrowth: MonthlyPoint[];
  topStores: TopStore[];
}

// ─── Helper: group an array of Date objects by "Mon YYYY" ────────────────────
function groupByMonth(dates: Date[]): MonthlyPoint[] {
  const counts: Record<string, number> = {};

  for (const date of dates) {
    const label = date.toLocaleString('en-US', { month: 'short', year: 'numeric' });
    counts[label] = (counts[label] ?? 0) + 1;
  }

  // Sort chronologically
  return Object.entries(counts)
    .map(([month, count]) => ({ month, count }))
    .sort((a, b) => {
      const da = new Date(`1 ${a.month}`);
      const db = new Date(`1 ${b.month}`);
      return da.getTime() - db.getTime();
    });
}

// ─── Main analytics function ──────────────────────────────────────────────────
export async function getAnalytics(): Promise<AnalyticsData> {
  // Fetch the last 12 months of store and user creation dates in parallel
  const twelveMonthsAgo = new Date();
  twelveMonthsAgo.setMonth(twelveMonthsAgo.getMonth() - 11);
  twelveMonthsAgo.setDate(1);
  twelveMonthsAgo.setHours(0, 0, 0, 0);

  const [storeDates, userDates, topStoresRaw] = await Promise.all([
    // Store creation dates
    prisma.store.findMany({
      where: { created_at: { gte: twelveMonthsAgo } },
      select: { created_at: true },
      orderBy: { created_at: 'asc' },
    }),

    // User creation dates (store admins only — most meaningful growth metric)
    prisma.user.findMany({
      where: {
        created_at: { gte: twelveMonthsAgo },
        OR: [{ role: 'STORE_ADMIN' }, { role: 'USER' }],
      },
      select: { created_at: true },
      orderBy: { created_at: 'asc' },
    }),

    // Top 5 stores by product count
    prisma.store.findMany({
      take: 5,
      orderBy: { products: { _count: 'desc' } },
      include: {
        _count: { select: { products: true } },
        adminstore: {
          select: { nom: true, prenom: true },
        },
      },
    }),
  ]);

  const storesGrowth = groupByMonth(storeDates.map((s) => s.created_at));
  const usersGrowth  = groupByMonth(userDates.map((u) => u.created_at));

  const topStores: TopStore[] = topStoresRaw.map((store) => ({
    id: store.id,
    name: store.name,
    owner: `${store.adminstore.prenom} ${store.adminstore.nom}`.trim() || '—',
    product_count: store._count.products,
    is_active: store.is_active,
  }));

  return { storesGrowth, usersGrowth, topStores };
}
