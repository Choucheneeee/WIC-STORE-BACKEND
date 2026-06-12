import bcrypt from 'bcrypt';
import prisma from '../db';
import { SafeUser, UpdateProfileBody, ChangePasswordBody } from '../types/auth.types';

// ─── Helper ──────────────────────────────────────────────────────────────────
// Resolves the phone field for a given user by joining through AdminStore.
// The User model itself has no phone column — phone lives in AdminStore.
async function resolvePhone(userId: number): Promise<string | null> {
  const adminStore = await prisma.adminStore.findFirst({
    where: { user_id: userId },
    select: { phone: true },
  });
  return adminStore?.phone ?? null;
}

// ─── Helper ──────────────────────────────────────────────────────────────────
// Resolves prenom for a given user from AdminStore.
// User.name maps to adminStore.nom; prenom lives in AdminStore.
async function resolvePrenom(userId: number): Promise<string | null> {
  const adminStore = await prisma.adminStore.findFirst({
    where: { user_id: userId },
    select: { prenom: true },
  });
  return adminStore?.prenom ?? null;
}

// ─── GET /api/auth/me ─────────────────────────────────────────────────────────
export async function getUserById(userId: number): Promise<SafeUser | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      user_type: true,
      image: true,
      created_at: true,
      // Include linked AdminStore to get prenom + phone
      adminstores: {
        select: {
          nom: true,
          prenom: true,
          phone: true,
        },
        take: 1,
      },
    },
  });

  if (!user) return null;

  const adminstore = user.adminstores[0] ?? null;

  return {
    id: user.id,
    email: user.email,
    // name on the User model stores the nom/last-name for adminstore users.
    // AdminStore.nom is the canonical source; fall back to User.name.
    name: adminstore?.nom ?? user.name ?? null,
    prenom: adminstore?.prenom ?? null,
    phone: adminstore?.phone ?? null,
    role: user.role,
    user_type: user.user_type,
    image: user.image,
    createdAt: user.created_at,
  };
}

// ─── PUT /api/auth/me ─────────────────────────────────────────────────────────
export async function updateUserProfile(
  userId: number,
  body: UpdateProfileBody
): Promise<SafeUser> {
  const { name, prenom, phone, image } = body;

  // Update User table (name and image live on User)
  const userUpdateData: { name?: string; image?: string; updated_at: Date } = {
    updated_at: new Date(),
  };
  if (name !== undefined) userUpdateData.name = name.trim();
  if (image !== undefined) userUpdateData.image = image.trim();

  await prisma.user.update({
    where: { id: userId },
    data: userUpdateData,
  });

  // Update AdminStore table (prenom and phone live there)
  const adminStoreUpdateData: { nom?: string; prenom?: string; phone?: string } = {};
  if (name !== undefined) adminStoreUpdateData.nom = name.trim();
  if (prenom !== undefined) adminStoreUpdateData.prenom = prenom.trim();
  if (phone !== undefined) adminStoreUpdateData.phone = phone.trim();

  if (Object.keys(adminStoreUpdateData).length > 0) {
    // Only update if the user actually has an AdminStore record
    const adminStore = await prisma.adminStore.findFirst({
      where: { user_id: userId },
    });
    if (adminStore) {
      await prisma.adminStore.update({
        where: { id: adminStore.id },
        data: adminStoreUpdateData,
      });
    }
  }

  // Return the fresh full profile
  const updated = await getUserById(userId);
  // getUserById never returns null here because we just confirmed the user exists
  return updated!;
}

// ─── PUT /api/auth/me/password ────────────────────────────────────────────────
export async function changeUserPassword(
  userId: number,
  body: ChangePasswordBody
): Promise<void> {
  const { currentPassword, newPassword } = body;

  // Fetch stored hash — must select password explicitly
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { password: true },
  });

  if (!user) {
    // Should never happen because auth middleware already validated the token,
    // but guard defensively.
    const err: any = new Error('User not found');
    err.statusCode = 404;
    throw err;
  }

  // Verify current password
  const isMatch = await bcrypt.compare(currentPassword, user.password);
  if (!isMatch) {
    const err: any = new Error('Current password is incorrect');
    err.statusCode = 400;
    throw err;
  }

  // Validate new password length (minimum 8 chars per spec)
  if (newPassword.length < 8) {
    const err: any = new Error('New password must be at least 8 characters');
    err.statusCode = 400;
    throw err;
  }

  // Reject if new password is the same as the current one
  const isSame = await bcrypt.compare(newPassword, user.password);
  if (isSame) {
    const err: any = new Error('New password must be different from the current password');
    err.statusCode = 400;
    throw err;
  }

  // Hash and persist
  const hashedPassword = await bcrypt.hash(newPassword, 12);
  await prisma.user.update({
    where: { id: userId },
    data: {
      password: hashedPassword,
      updated_at: new Date(),
    },
  });
}
