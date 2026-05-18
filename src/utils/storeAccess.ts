import { PrismaClient } from '@prisma/client';


export const prisma = new PrismaClient();
export async function canManageStore(userId: number, storeId: number): Promise<boolean> {
  // User is adminstore?
  const adminStore = await prisma.adminStore.findFirst({
    where: { user_id: userId },
    include: { stores: { where: { id: storeId } } },
  });
  if (adminStore && adminStore.stores.length > 0) return true;

  // User is employee of this store?
  const employee = await prisma.employee.findFirst({
    where: { user_id: userId, store_id: storeId, is_active: true },
  });
  if (employee) return true;

  return false;


}
