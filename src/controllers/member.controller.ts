import { Request, Response } from 'express';
import prisma from '../db';
import { canManageStore } from '../utils/storeAccess';
import bcrypt from 'bcrypt';
import crypto from 'crypto';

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
    admin: "STORE_ADMIN",
    editor: "MANAGER",
    viewer: "USER",
  };
export const getMembers = async (req: Request, res: Response) => {
  try {
    const storeId = Number(req.params.storeId);
    const userId = (req as any).user?.id;

    if (!storeId || isNaN(storeId)) {
      return res.status(400).json({ message: "Valid storeId is required" });
    }

    const store = await prisma.store.findUnique({ where: { id: storeId } });
    if (!store) {
      return res.status(404).json({ message: "Store not found" });
    }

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
      return res.status(403).json({ message: "Not allowed" });
    }

    // Fetch employees with user details
    const employees = await prisma.employee.findMany({
      where: { store_id: storeId },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            role: true,
            user_type: true,
            created_at: true,
          },
        },
      },
      orderBy: { id: "asc" },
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
    console.error("Get members error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

export const addMember = async (req: Request, res: Response) => {
  try {
    const { storeId, prenom, nom, position, userId: existingUserId, email, password, role } = req.body;
    const authenticatedUserId = (req as any).user?.id;

    if (!storeId) {
      return res.status(400).json({ message: "storeId is required" });
    }

    const authorized = await canManageStore(authenticatedUserId, Number(storeId));
// POST /api/stores/:storeId/members
// Helper to generate a random password (16 chars)
function generateRandomPassword(): string {
  return crypto.randomBytes(16).toString('hex');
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
      return res.status(403).json({ message: "Not allowed" });
    }

    // Check store exists
    const store = await prisma.store.findUnique({ where: { id: storeId } });
    if (!store) {
      return res.status(404).json({ message: "Store not found" });
    }

export const inviteMember = async (req: Request, res: Response) => {
  try {
    const storeId = Number(req.params.storeId);
    const { email, role } = req.body;
    const authenticatedUserId = (req as any).user?.id;

    if (!storeId || isNaN(storeId) || !email || !role) {
      return res.status(400).json({
        message: "storeId, email and role are required",
      });
    }

    // Check authorization
    const authorized = await canManageStore(authenticatedUserId, storeId);
    if (!authorized) {
      return res.status(403).json({ message: "Not allowed" });
    }

    // Validate role
    const validRoles = ["admin", "editor", "viewer"];
    if (!validRoles.includes(role)) {
      return res.status(400).json({ message: "Invalid role. Must be admin, editor, or viewer" });
    }

    // Check if user with this email already exists as employee in this store
    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      const existingEmployee = await prisma.employee.findFirst({
        where: { store_id: storeId, user_id: existingUser.id },
      });
      if (existingEmployee) {
        return res.status(409).json({ message: "This user is already a member of this store" });
      }
    }

    // Check for pending invitation to same email for same store
    const existingInvitation = await prisma.invitation.findFirst({
      where: {
        store_id: storeId,
        email,
        status: "pending",
      },
    });

    if (existingInvitation) {
      return res.status(409).json({ message: "A pending invitation already exists for this email" });
    }

    const token = crypto.randomBytes(32).toString("hex");

    await prisma.invitation.create({
      data: {
        store_id: storeId,
        email: email.toLowerCase().trim(),
        role,
        token,
        status: "pending",
      },
    });

    const inviteLink = `${process.env.FRONT_URL || "http://localhost:3000"}/employee/register?token=${token}`;

    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: process.env.MAIL_USER,
        pass: process.env.MAIL_PASS,
      },
    });

    await transporter.sendMail({
      from: `"WIC Store" <${process.env.MAIL_USER}>`,
      to: email.toLowerCase().trim(),
      subject: "Invitation to join WIC Store",
      text: `You are invited to join a WIC Store. Role: ${role}. Click here to accept: ${inviteLink}`,
      html: `
        <h2>Invitation to join WIC Store</h2>
        <p>You have been invited to join a store on WIC Store platform.</p>
        <p><strong>Role:</strong> ${role}</p>
        <p><a href="${inviteLink}" style="padding:12px 24px;background:#007bff;color:#fff;text-decoration:none;border-radius:4px;">Accept Invitation</a></p>
        <p style="color:#666;font-size:12px;">Or copy this link: ${inviteLink}</p>
      `,
    });

    return res.status(200).json({
      success: true,
      message: "Invitation sent successfully",
    });
  } catch (error) {
    console.error("Invite member error:", error);
    return res.status(500).json({ message: "Error sending invitation email" });
  }
};

/* ============================================================
   GET INVITATION by token (for employee registration page)
export const getInvitationByToken = async (req: Request, res: Response) => {
  try {
    const token = req.params.token as string;

    if (!token) {
      return res.status(400).json({ message: "Token is required" });
    }

    const invitation = await prisma.invitation.findFirst({
      where: {
        token: token,
        status: "pending",
      },
      include: {
        store: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    if (!invitation) {
      return res.status(404).json({ message: "Invalid or expired invitation" });
    }

    // Check if invitation is older than 7 days
    const createdAt = new Date(invitation.created_at);
    const now = new Date();
    const diffDays = (now.getTime() - createdAt.getTime()) / (1000 * 60 * 60 * 24);

    if (diffDays > 7) {
      await prisma.invitation.update({
        where: { id: invitation.id },
        data: { status: "expired" },
      });
      return res.status(410).json({ message: "Invitation has expired" });
    }

    return res.json({
      id: invitation.id,
      store_id: invitation.store_id,
      store_name: (invitation as any).store?.name || "",
      email: invitation.email,
      role: invitation.role,
      token: invitation.token,
      status: invitation.status,
    });
  } catch (error) {
    console.error("Get invitation error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

/* ============================================================
   DELETE MEMBER (employee)
export const deleteMember = async (req: Request, res: Response) => {
  try {
    const memberId = Number(req.params.id);
    const authenticatedUserId = (req as any).user?.id;

    if (!memberId || isNaN(memberId)) {
      return res.status(400).json({ message: "Valid member id is required" });
    }

    // Get employee to find store
    const employee = await prisma.employee.findUnique({
      where: { id: memberId },
    });

    if (!employee) {
      return res.status(404).json({ message: "Member not found" });
    }

    // Check authorization
    const authorized = await canManageStore(authenticatedUserId, employee.store_id);
    if (!authorized) {
      return res.status(403).json({ message: "Not allowed" });
    }

    // Prevent deleting yourself if you're the last admin
    const adminsCount = await prisma.employee.count({
      where: {
        store_id: employee.store_id,
        position: "admin",
        is_active: true,
      },
    });

    if (employee.position === "admin" && adminsCount <= 1) {
      return res.status(400).json({ message: "Cannot delete the last admin" });
    }

    await prisma.employee.delete({ where: { id: memberId } });

    // Also delete associated user to keep clean
    await prisma.user.delete({ where: { id: employee.user_id } }).catch(() => {
      // User might have other relations, ignore error
    });

    return res.status(200).json({
      success: true,
      message: "Member deleted successfully",
    });
  } catch (error) {
    console.error("Delete member error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

/* ============================================================
   REGISTER EMPLOYEE from invitation token
export const registerEmployeeFromInvitation = async (req: Request, res: Response) => {
  try {
    const { token, prenom, nom, password } = req.body;

    if (!token || !prenom || !nom || !password) {
      return res.status(400).json({ message: "All fields are required: token, prenom, nom, password" });
    }

    if (password.length < 6) {
      return res.status(400).json({ message: "Password must be at least 6 characters" });
    }

    const invitation = await prisma.invitation.findFirst({
      where: {
        token,
        status: "pending",
      },
    });

    if (!invitation) {
      return res.status(404).json({ message: "Invalid or expired invitation" });
    }

    // Check if user already exists with this email
    const existingUser = await prisma.user.findUnique({
      where: { email: invitation.email },
    });

    if (existingUser) {
      return res.status(409).json({ message: "An account with this email already exists" });
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    const userRole = mapInvitationRoleToUserRole(invitation.role);

    // Create user
    const newUser = await prisma.user.create({
      data: {
        email: invitation.email,
        password: hashedPassword,
        role: userRole,
        user_type: "store_employee",
      },
    });

    // Create employee record
    const employee = await prisma.employee.create({
      data: {
        store_id: invitation.store_id,
        user_id: newUser.id,
        prenom,
        nom,
        position: invitation.role, // admin / editor / viewer
        is_active: true,
    // Find or create user by email
    let user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      // Auto-create user with a random password
      const randomPassword = generateRandomPassword();
      const hashedPassword = await bcrypt.hash(randomPassword, 12);
      const dbRole = mapRoleToDbRole(role); // 'STORE_ADMIN', 'MANAGER', or 'USER'
      user = await prisma.user.create({
        data: {
          email,
          password: hashedPassword,
          role: dbRole,
          user_type: 'store_employee', // or 'user' based on your logic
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

    // Create employee
    // NOTE: Cast to `any` on data + result is a temporary workaround because the
    // Prisma generated client is stale and doesn't yet include the `phone` field
    // on Employee. Run `npx prisma generate` to remove these casts.
    const employee = await (prisma.employee.create as any)({
      data: {
        store_id: storeId,
        user_id: user.id,
        prenom,
        nom,
        phone: phone || null,
        is_active: status === 'active',
      },
    });

    // Mark invitation as accepted
    await prisma.invitation.update({
      where: { id: invitation.id },
      data: { status: "accepted" },
    });

    // Generate JWT token for immediate login
    const authToken = jwt.sign(
      {
        id: newUser.id,
        email: newUser.email,
        user_type: "store_employee",
        storeId: employee.store_id,
        role: employee.position,
      },
      JWT_SECRET,
      { expiresIn: "7d" }
    );

    return res.status(201).json({
      success: true,
      message: "Employee account created successfully",
      token: authToken,
      user: {
        id: newUser.id,
        email: newUser.email,
        user_type: "store_employee",
      },
      employee: {
        id: employee.id,
        prenom: employee.prenom,
        nom: employee.nom,
        name: `${employee.prenom} ${employee.nom}`.trim(),
        role: employee.position,
        storeId: employee.store_id,
      },
      storeId: invitation.store_id,
    });
  } catch (error) {
    console.error("Register employee error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

/* ============================================================
   EMPLOYEE LOGIN
============================================================ */
export const employeeLogin = async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: "Email and password are required" });
    }

    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() },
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

    // Update user role if it changed (e.g., from previous role to the new one)
    const expectedDbRole = mapRoleToDbRole(role);
    if (user.role !== expectedDbRole) {
      await prisma.user.update({
        where: { id: user.id },
        data: { role: expectedDbRole },
      });
    }

    // Return created member in frontend format
    const newMember = {
      id: employee.id,
      name: `${employee.prenom} ${employee.nom}`.trim(),
      email: employee.user.email,
      role: mapDbRoleToFrontendRole(expectedDbRole),
      phone: employee.phone,
      status: employee.is_active ? 'active' : 'inactive',
      created_at: employee.user.created_at,
    };

    res.status(201).json(newMember);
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

export const getEmployeeProfile = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;

    if (!userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        employees: {
          include: {
            store: {
              select: {
                id: true,
                name: true,
                address: true,
                phone: true,
                ville: true,
              },
            },
          },
        },
      },
    });

    if (!user || user.user_type !== "store_employee") {
      return res.status(403).json({ message: "Not an employee account" });
    }

    const employee = user.employees?.[0];

    if (!employee) {
      return res.status(404).json({ message: "Employee record not found" });
    }

    return res.json({
      user: {
        id: user.id,
        email: user.email,
        user_type: user.user_type,
      },
      employee: {
        id: employee.id,
        prenom: employee.prenom,
        nom: employee.nom,
        name: `${employee.prenom} ${employee.nom}`.trim(),
        role: employee.position,
        is_active: employee.is_active,
        storeId: employee.store_id,
        storeName: employee.store?.name || "",
        store: employee.store,
      },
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