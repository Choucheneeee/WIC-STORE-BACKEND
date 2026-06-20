import { Request, Response } from 'express';
import prisma from '../db';
import { canManageStore } from '../utils/storeAccess';
import bcrypt from 'bcrypt';
import crypto from 'crypto';
import { sendEmployeeInviteEmail } from '../services/email.service';

// Helper: map frontend role to DB user.role
function mapRoleToDbRole(role: string): string {
  switch (role) {
    case 'admin':   return 'STORE_ADMIN';
    case 'editor':  return 'MANAGER';
    case 'viewer':  return 'USER';
    default:        return 'USER';
  }
}

// Helper: map DB user.role to frontend role
function mapDbRoleToFrontendRole(dbRole: string): string {
  const roleMap: Record<string, string> = {
    ADMIN: 'admin',
    STORE_ADMIN: 'admin',
    MANAGER: 'editor',
    USER: 'viewer',
  };
  return roleMap[dbRole] || 'editor';
}

// Helper: split full name into prenom and nom
function splitFullName(fullName: string): { prenom: string; nom: string } {
  const parts = fullName.trim().split(' ');
  if (parts.length === 1) {
    return { prenom: parts[0], nom: '' };
  }
  const prenom = parts[0];
  const nom = parts.slice(1).join(' ');
  return { prenom, nom };
}

// GET /api/stores/:storeId/members
export const getMembers = async (req: Request, res: Response) => {
  try {
    const storeId = parseInt(req.params.storeId as string);
    const userId = (req as any).user?.id;

    // Authorization
    const authorized = await canManageStore(userId, storeId);
    if (!authorized) {
      return res.status(403).json({ message: 'You are not allowed to view members of this store' });
    }

    // Fetch employees with user details
    const employees = await prisma.employee.findMany({
      where: { store_id: storeId },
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

    // Transform to frontend Member interface
    const members = employees.map(emp => ({
      id: emp.id,
      name: `${emp.prenom} ${emp.nom}`.trim(),
      email: emp.user.email,
      role: mapDbRoleToFrontendRole(emp.user.role),
      status: emp.is_active ? 'active' : 'inactive',
      created_at: emp.user.created_at,
    }));

    res.json(members);
  } catch (error) {
    console.error('Get members error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

// POST /api/stores/:storeId/members
// Helper to generate a readable temporary password (10 chars)
function generateRandomPassword(): string {
  // Use letters + digits only (no ambiguous characters) for readability in email
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  return Array.from(crypto.randomBytes(10))
    .map(b => chars[b % chars.length])
    .join('');
}

export const createMember = async (req: Request, res: Response) => {
  try {
    const storeId = parseInt(req.params.storeId as string);
    const userId = (req as any).user?.id;
    const { name, email, role, phone, status } = req.body;

    // Validation
    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      return res.status(400).json({ message: 'Name is required' });
    }
    if (!email || typeof email !== 'string' || !email.includes('@')) {
      return res.status(400).json({ message: 'Valid email is required' });
    }
    if (!role || !['admin', 'editor', 'viewer'].includes(role)) {
      return res.status(400).json({ message: 'Valid role (admin/editor/viewer) is required' });
    }

    // Authorization
    const authorized = await canManageStore(userId, storeId);
    if (!authorized) {
      return res.status(403).json({ message: 'You are not allowed to add members to this store' });
    }

    // Check store exists
    const store = await prisma.store.findUnique({ where: { id: storeId } });
    if (!store) {
      return res.status(404).json({ message: 'Store not found' });
    }

    // Decide whether to create a new user or reuse an existing one.
    // Track whether this is a brand-new account so we know whether to send the email.
    let user = await prisma.user.findUnique({ where: { email } });
    let isNewUser = false;
    // clearTextPassword is only set for new users — needed for the invite email.
    let clearTextPassword: string | null = null;

    if (!user) {
      isNewUser = true;
      clearTextPassword = generateRandomPassword();
      const hashedPassword = await bcrypt.hash(clearTextPassword, 12);
      const dbRole = mapRoleToDbRole(role);
      user = await prisma.user.create({
        data: {
          email,
          password: hashedPassword,
          role: dbRole,
          user_type: 'store_employee',
        },
      });
    }

    // Check if already an employee of this store
    const existingEmployee = await prisma.employee.findFirst({
      where: { store_id: storeId, user_id: user.id },
    });
    if (existingEmployee) {
      return res.status(409).json({ message: 'User is already a member of this store' });
    }

    // Split full name into prenom / nom
    const nameParts = name.trim().split(' ');
    const prenom = nameParts[0];
    const nom = nameParts.slice(1).join(' ') || '';

    // Create employee record
    const employee = await (prisma.employee.create as any)({
      data: {
        store_id: storeId,
        user_id: user.id,
        prenom,
        nom,
        phone: phone || null,
        is_active: status === 'active',
      },
      include: {
        user: {
          select: { email: true, role: true, created_at: true },
        },
      },
    }) as {
      id: number;
      prenom: string;
      nom: string;
      phone: string | null;
      is_active: boolean;
      user: { email: string; role: string; created_at: Date };
    };

    // Update user role if it changed
    const expectedDbRole = mapRoleToDbRole(role);
    if (user.role !== expectedDbRole) {
      await prisma.user.update({
        where: { id: user.id },
        data: { role: expectedDbRole },
      });
    }

    // ── Send invitation email ────────────────────────────────────────────────
    // Only for brand-new accounts (we have the clear-text password).
    // Existing users already know their credentials.
    let emailStatus: 'sent' | 'failed' | 'skipped' = 'skipped';
    let emailWarning: string | undefined;

    console.log("isNewUser!",isNewUser)
    console.log("clearTextPassword",clearTextPassword)
    if (isNewUser && clearTextPassword) {
      try {
        console.log("i will sent email")
        await sendEmployeeInviteEmail({
          employeeName: name.trim(),
          email,
          temporaryPassword: clearTextPassword,
          storeName: store.name,
        });
        emailStatus = 'sent';
        console.log(`[createMember] Invite email sent to ${email}`);
      } catch (emailErr) {
        emailStatus = 'failed';
        emailWarning = 'Employee created but email could not be sent.';
        console.error('[createMember] Email send failed:', emailErr);
      }
    }

    // Build response — never expose password hashes
    const newMember = {
      id: employee.id,
      name: `${employee.prenom} ${employee.nom}`.trim(),
      email: employee.user.email,
      role: mapDbRoleToFrontendRole(expectedDbRole),
      phone: employee.phone,
      status: employee.is_active ? 'active' : 'inactive',
      created_at: employee.user.created_at,
    };

    const message =
      emailStatus === 'sent'
        ? 'Employee created and credentials sent by email.'
        : emailStatus === 'failed'
        ? (emailWarning ?? 'Employee created but email could not be sent.')
        : 'Employee created successfully.';

    return res.status(201).json({
      ...newMember,
      message,
      emailStatus,
    });
  } catch (error) {
    console.error('Create member error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

// PUT /api/stores/:storeId/members/:memberId
export const updateMember = async (req: Request, res: Response) => {
  try {
    const storeId = parseInt(req.params.storeId as string);
    const memberId = parseInt(req.params.memberId as string);
    const userId = (req as any).user?.id;
    const { name, email, role, status } = req.body;

    // Validation
    if (name !== undefined && (typeof name !== 'string' || name.trim().length === 0)) {
      return res.status(400).json({ message: 'Name must be a non-empty string' });
    }
    if (email !== undefined && (typeof email !== 'string' || !email.includes('@'))) {
      return res.status(400).json({ message: 'Valid email is required' });
    }
    if (role !== undefined && !['admin', 'editor', 'viewer'].includes(role)) {
      return res.status(400).json({ message: 'Role must be admin, editor, or viewer' });
    }

    // Authorization
    const authorized = await canManageStore(userId, storeId);
    if (!authorized) {
      return res.status(403).json({ message: 'You are not allowed to update members of this store' });
    }

    // Fetch existing employee
    const employee = await prisma.employee.findFirst({
      where: { id: memberId, store_id: storeId },
      include: { user: true },
    });
    if (!employee) {
      return res.status(404).json({ message: 'Member not found in this store' });
    }

    // Prepare employee update data
    const employeeUpdateData: any = {};
    if (name) {
      const { prenom, nom } = splitFullName(name);
      employeeUpdateData.prenom = prenom;
      employeeUpdateData.nom = nom;
    }
    if (status !== undefined) employeeUpdateData.is_active = status === 'active';

    // Update employee
    const updatedEmployee: any = await prisma.employee.update({
      where: { id: memberId },
      data: employeeUpdateData,
      include: { user: { select: { email: true, role: true, created_at: true } } },
    });

    // Update user email and role if provided
    const userUpdateData: any = {};
    if (email && email !== employee.user.email) {
      const existingUser = await prisma.user.findUnique({ where: { email } });
      if (existingUser && existingUser.id !== employee.user_id) {
        return res.status(409).json({ message: 'Email already used by another user' });
      }
      userUpdateData.email = email;
    }
    if (role) {
      userUpdateData.role = mapRoleToDbRole(role);
    }

    if (Object.keys(userUpdateData).length > 0) {
      await prisma.user.update({
        where: { id: employee.user_id },
        data: userUpdateData,
      });
    }

    // Fetch final user data
    const finalUser = await prisma.user.findUnique({
      where: { id: employee.user_id },
      select: { email: true, role: true, created_at: true },
    });

    const updatedMember = {
      id: updatedEmployee.id,
      name: `${updatedEmployee.prenom} ${updatedEmployee.nom}`.trim(),
      email: finalUser!.email,
      role: mapDbRoleToFrontendRole(finalUser!.role),
      status: updatedEmployee.is_active ? 'active' : 'inactive',
      created_at: finalUser!.created_at,
    };

    res.json(updatedMember);
  } catch (error) {
    console.error('Update member error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

// DELETE /api/stores/:storeId/members/:memberId
export const deleteMember = async (req: Request, res: Response) => {
  try {
    const storeId = parseInt(req.params.storeId as string);
    const memberId = parseInt(req.params.memberId as string);
    const userId = (req as any).user?.id;

    // Authorization
    const authorized = await canManageStore(userId, storeId);
    if (!authorized) {
      return res.status(403).json({ message: 'You are not allowed to delete members from this store' });
    }

    // Check member exists in this store
    const employee = await prisma.employee.findFirst({
      where: { id: memberId, store_id: storeId },
    });
    if (!employee) {
      return res.status(404).json({ message: 'Member not found in this store' });
    }

    // Delete the employee record (does not delete the user account)
    await prisma.employee.delete({ where: { id: memberId } });

    res.status(200).json({ message: 'Member deleted successfully' });
  } catch (error) {
    console.error('Delete member error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};