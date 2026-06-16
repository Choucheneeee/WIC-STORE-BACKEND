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

// ─── Single store detail returned by GET /api/admin/stores/:id ───────────────
export interface AdminStoreDetail {
  id: number;
  name: string;
  description: string | null;
  address: string | null;
  phone: string | null;
  ville: string | null;
  subdomain: string | null;
  is_active: boolean;
  created_at: string;
  categorie: { id: number; nom: string } | null;
  owner: {
    id: number;
    name: string;
    email: string;
    phone: string;
  };
  employees: {
    id: number;
    nom: string;
    prenom: string;
    position: string | null;
    phone: string | null;
    is_active: boolean;
  }[];
  products: {
    id: number;
    name: string;
    price: string;
    stock: number;
    image: string | null;
  }[];
}

// ─── Owner detail page: GET /api/admin/users/:id/details ─────────────────────
export interface AdminUserDetail {
  owner: {
    id: number;
    name: string | null;
    email: string;
    phone: string;
    is_active: boolean;
    created_at: string;
    storeCount: number;
  };
  stores: {
    id: number;
    name: string;
    address: string | null;
    ville: string | null;
    phone: string | null;
    is_active: boolean;
    created_at: string;
    categorie: string | null;
    employeesCount: number;
    productsCount: number;
  }[];
  stats: {
    totalStores: number;
    activeStores: number;
    totalEmployees: number;
    totalProducts: number;
  };
}
