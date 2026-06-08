// ─── Role constants ───────────────────────────────────────────────────────────
export const ROLES = {
  SUPER_ADMIN: 'SUPER_ADMIN',  // Platform owner — access to /api/admin/*
  STORE_ADMIN: 'STORE_ADMIN',  // Store owner — access to /api/store/* for own stores
  MANAGER:     'MANAGER',      // Store employee with elevated rights
  USER:        'USER',         // Default role (store employee viewer / newly registered)
} as const;

// ─── Permission map ───────────────────────────────────────────────────────────
// Each key maps to the list of roles that may exercise it.
// A user passes the check when their role is in that list.
export const PERMISSIONS = {
  // Platform-level: view dashboard statistics and all stores
  VIEW_ADMIN_DASHBOARD: [ROLES.SUPER_ADMIN],

  // Platform-level: create / revoke platform admin accounts
  MANAGE_PLATFORM_ADMINS: [ROLES.SUPER_ADMIN],
} as const;

// ─── Guard function ───────────────────────────────────────────────────────────
export function hasPermission(
  role: string,
  permission: keyof typeof PERMISSIONS
): boolean {
  const allowedRoles = PERMISSIONS[permission];
  return allowedRoles
    ? (allowedRoles as readonly string[]).includes(role)
    : false;
}
