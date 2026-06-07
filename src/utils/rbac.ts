export const ROLES = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  STORE_ADMIN: 'STORE_ADMIN',
  MANAGER: 'MANAGER',
  USER: 'USER',
} as const;

export const PERMISSIONS = {
  MANAGE_PLATFORM_ADMINS: [ROLES.SUPER_ADMIN],
} as const;

export function hasPermission(role: string, permission: keyof typeof PERMISSIONS): boolean {
  const allowedRoles = PERMISSIONS[permission];
  return allowedRoles ? (allowedRoles as readonly string[]).includes(role) : false;
}
