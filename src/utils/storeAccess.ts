import { PrismaClient } from "@prisma/client";

export const prisma = new PrismaClient();

/**
 * Check if a user can manage a store.
 * Returns true if:
 *  - User is the adminstore owner of the store
 *  - User is an active employee of the store (admin or editor role)
 */
export async function canManageStore(userId: number, storeId: number): Promise<boolean> {
  if (!userId || !storeId) return false;

  // Check if user is the adminstore owner of this store
  const adminStore = await prisma.adminStore.findFirst({
    where: { user_id: userId },
    include: { stores: { where: { id: storeId } } },
  });

  if (adminStore && adminStore.stores.length > 0) {
    return true;
  }

  // Check if user is an employee of this store with admin or editor role
  const employee = await prisma.employee.findFirst({
    where: {
      user_id: userId,
      store_id: storeId,
      is_active: true,
      position: { in: ["admin", "editor"] },
    },
  });

  if (employee) {
    return true;
  }

  return false;
}

/**
 * Check if a user can view a store (including viewers).
 * Returns true if:
 *  - User is the adminstore owner
 *  - User is any active employee (admin, editor, or viewer)
 */
export async function canViewStore(userId: number, storeId: number): Promise<boolean> {
  if (!userId || !storeId) return false;

  // Check if user is the adminstore owner
  const adminStore = await prisma.adminStore.findFirst({
    where: { user_id: userId },
    include: { stores: { where: { id: storeId } } },
  });

  if (adminStore && adminStore.stores.length > 0) {
    return true;
  }

  // Check if user is any active employee of this store
  const employee = await prisma.employee.findFirst({
    where: {
      user_id: userId,
      store_id: storeId,
      is_active: true,
    },
  });

  if (employee) {
    return true;
  }

  return false;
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