import { Request, Response } from 'express';
import prisma from '../db';
import { canManageStore } from '../utils/storeAccess';

// Map database user.role to frontend expected values: 'admin', 'editor', 'viewer'
function mapUserRoleToMemberRole(userRole: string): string {
  const roleMap: Record<string, string> = {
    ADMIN: 'admin',
    STORE_ADMIN: 'admin',
    MANAGER: 'editor',
    USER: 'viewer',
  };
  return roleMap[userRole] || 'editor';
}

export const getMembers = async (req: Request, res: Response) => {
  try {
    const storeId = parseInt(req.params.storeId as string);
    const userId = (req as any).user?.id; // from auth middleware

    // Pagination (optional)
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 100;
    const offset = (page - 1) * limit;

    // 1. Verify store exists
    const store = await prisma.store.findUnique({ where: { id: storeId } });
    if (!store) {
      return res.status(404).json({ message: 'Store not found' });
    }

    // 2. Authorization – only adminstore or employees of this store
    const authorized = await canManageStore(userId, storeId);
    if (!authorized) {
      return res.status(403).json({ message: 'You are not allowed to view members of this store' });
    }

    // 3. Query employees with user data
    const where = { store_id: storeId };
    const total = await prisma.employee.count({ where });

    const employees = await prisma.employee.findMany({
      where,
      skip: offset,
      take: limit,
      include: {
        user: {
          select: {
            email: true,
            role: true,
            created_at: true,
          },
        },
      },
      orderBy: { id: 'asc' },
    });

    // 4. Transform to frontend Member interface
    const members = employees.map((emp) => ({
      id: emp.id,
      name: `${emp.prenom} ${emp.nom}`.trim(),
      email: emp.user.email,
      role: mapUserRoleToMemberRole(emp.user.role),
      phone: null,                       // phone not stored on Employee yet
      status: emp.is_active ? 'active' : 'inactive',
      created_at: emp.user.created_at,
    }));

    // 5. Return response (array or paginated object)
    if (req.query.page || req.query.limit) {
      return res.json({
        data: members,
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
      });
    } else {
      // Frontend expects a plain array
      return res.json(members);
    }
  } catch (error) {
    console.error('Get members error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};