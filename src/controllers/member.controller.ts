import { Request, Response } from "express";
import prisma from "../db";
import { canManageStore } from "../utils/storeAccess";
import bcrypt from "bcrypt";
import nodemailer from "nodemailer";
import crypto from "crypto";
import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET || "secret";

function mapUserRoleToMemberRole(userRole: string): "admin" | "editor" | "viewer" {
  const roleMap: Record<string, "admin" | "editor" | "viewer"> = {
    ADMIN: "admin",
    STORE_ADMIN: "admin",
    MANAGER: "editor",
    USER: "viewer",
  };
  return roleMap[userRole] || "viewer";
}

function mapInvitationRoleToUserRole(role: string): string {
  const roleMap: Record<string, string> = {
    admin: "STORE_ADMIN",
    editor: "MANAGER",
    viewer: "USER",
  };
  return roleMap[role] || "USER";
}

/* ============================================================
   GET MEMBERS of a store
============================================================ */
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

    const authorized = await canManageStore(userId, storeId);
    if (!authorized) {
      return res.status(403).json({ message: "Not allowed" });
    }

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

    const members = employees.map((emp: any) => ({
      id: emp.id,
      user_id: emp.user_id,
      name: ((emp.prenom || "") + " " + (emp.nom || "")).trim(),
      email: emp.user?.email || "",
      role: emp.position || mapUserRoleToMemberRole(emp.user?.role || "USER"),
      user_type: emp.user?.user_type || "store_employee",
      status: emp.is_active ? "active" : "inactive",
      created_at: emp.user?.created_at,
    }));

    return res.json(members);
  } catch (error) {
    console.error("Get members error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

/* ============================================================
   ADD MEMBER manually (existing user or new user)
============================================================ */
export const addMember = async (req: Request, res: Response) => {
  try {
    const { storeId, prenom, nom, position, userId: existingUserId, email, password, role } = req.body;
    const authenticatedUserId = (req as any).user?.id;

    if (!storeId) {
      return res.status(400).json({ message: "storeId is required" });
    }

    const authorized = await canManageStore(authenticatedUserId, Number(storeId));
    if (!authorized) {
      return res.status(403).json({ message: "Not allowed" });
    }

    const store = await prisma.store.findUnique({ where: { id: Number(storeId) } });
    if (!store) {
      return res.status(404).json({ message: "Store not found" });
    }

    let targetUserId: number;

    if (existingUserId) {
      const user = await prisma.user.findUnique({ where: { id: Number(existingUserId) } });
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }
      targetUserId = Number(existingUserId);
    } else if (email && password) {
      const existingUser = await prisma.user.findUnique({ where: { email } });
      if (existingUser) {
        return res.status(409).json({ message: "User already exists" });
      }

      const hashedPassword = await bcrypt.hash(password, 12);
      const newUser = await prisma.user.create({
        data: {
          email,
          password: hashedPassword,
          role: mapInvitationRoleToUserRole(role || "viewer"),
          user_type: "store_employee",
        },
      });
      targetUserId = newUser.id;
    } else {
      return res.status(400).json({ message: "Provide userId or email + password" });
    }

    // Check if employee already exists for this user in this store
    const existingEmployee = await prisma.employee.findFirst({
      where: { store_id: Number(storeId), user_id: targetUserId },
    });

    if (existingEmployee) {
      return res.status(409).json({ message: "Employee already exists in this store" });
    }

    // Ensure user doesn't already have an employee record (1:1 relation)
    const userHasEmployee = await prisma.employee.findUnique({
      where: { user_id: targetUserId },
    });

    if (userHasEmployee) {
      return res.status(409).json({ message: "User is already an employee in another store" });
    }

    const employee = await prisma.employee.create({
      data: {
        store_id: Number(storeId),
        user_id: targetUserId,
        prenom: prenom || "",
        nom: nom || "",
        position: role || position || "viewer",
        is_active: true,
      },
    });

    return res.status(201).json({
      message: "Member added successfully",
      data: employee,
    });
  } catch (error) {
    console.error("Add member error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

/* ============================================================
   INVITE MEMBER by email (sends invitation link)
============================================================ */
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
============================================================ */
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
============================================================ */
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
============================================================ */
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
        employees: {
          include: {
            store: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
    });

    if (!user || user.user_type !== "store_employee") {
      return res.status(401).json({ message: "Invalid credentials" });
    }

    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
      return res.status(401).json({ message: "Invalid credentials" });
    }

    const employee = user.employees?.[0];

    if (!employee) {
      return res.status(403).json({ message: "No store associated with this employee account" });
    }

    if (!employee.is_active) {
      return res.status(403).json({ message: "Your account has been deactivated" });
    }

    const token = jwt.sign(
      {
        id: user.id,
        email: user.email,
        user_type: "store_employee",
        storeId: employee.store_id,
        role: employee.position,
      },
      JWT_SECRET,
      { expiresIn: "7d" }
    );

    return res.json({
      success: true,
      token,
      user: {
        id: user.id,
        email: user.email,
        user_type: "store_employee",
      },
      employee: {
        id: employee.id,
        prenom: employee.prenom,
        nom: employee.nom,
        name: `${employee.prenom} ${employee.nom}`.trim(),
        role: employee.position,
        storeId: employee.store_id,
        storeName: employee.store?.name || "",
      },
    });
  } catch (error) {
    console.error("Employee login error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

/* ============================================================
   GET EMPLOYEE PROFILE (from auth token)
============================================================ */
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
    });
  } catch (error) {
    console.error("Get employee profile error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};