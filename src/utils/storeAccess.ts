import { PrismaClient } from "@prisma/client";

export const prisma = new PrismaClient();
export async function canManageStore(userId: number, storeId: number, minRole?: 'STORE_ADMIN' | 'MANAGER'): Promise<boolean> {
  // User is adminstore?
  const adminStore = await prisma.adminStore.findFirst({
    where: { user_id: userId },
    include: { stores: { where: { id: storeId } } },
  });

  if (adminStore && adminStore.stores.length > 0) {
    return true;
  }

  // Check if user is an employee of this store with admin or editor role
  const employee = await prisma.employee.findFirst({
    where: { user_id: userId, store_id: storeId, is_active: true },
    include: { user: true }
  });
  if (!employee) return false;

  if (minRole) {
    if (minRole === 'STORE_ADMIN') {
      return employee.user.role === 'STORE_ADMIN';
    }
    if (minRole === 'MANAGER') {
      return employee.user.role === 'STORE_ADMIN' || employee.user.role === 'MANAGER';
    }
  }

  return true;
}

/**
 * Get employee role for a user in a specific store
 */
export async function getEmployeeRole(userId: number, storeId: number): Promise<string | null> {
  const employee = await prisma.employee.findFirst({
    where: {
      user_id: userId,
      store_id: storeId,
      is_active: true,
    },
  });

  return employee?.position || null;
}