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
    });
    if (!employee) {
      return res.status(404).json({ message: 'Member not found in this store' });
    }

    // Delete the employee record (does not delete the user account)
    await prisma.employee.delete({ where: { id: memberId } });

    res.status(200).json({ message: 'Member deleted successfully' });
  } catch (error) {
    console.error("Get employee profile error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};