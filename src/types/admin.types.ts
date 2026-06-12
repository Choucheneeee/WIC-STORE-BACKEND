// ─── Dashboard statistics response shape ─────────────────────────────────────
export interface DashboardStats {
  totalStores: number;
  activeStores: number;
  inactiveStores: number;
  totalAdmins: number;
  totalProducts: number;
  totalTemplates: number;
  totalMembers: number;
}

// ─── Store row returned to the admin dashboard stores table ──────────────────
export interface AdminStoreRow {
  id: number;
  name: string;
  owner: string;           // AdminStore nom + prenom
  email: string;           // linked User email
  phone: string | null;    // AdminStore phone
  ville: string | null;
  is_active: boolean;
  product_count: number;
  created_at: string;      // ISO string
}
