import { Response } from 'express';
import bcrypt from 'bcrypt';
import { PrismaClient } from '@prisma/client';
import { AuthRequest } from '../middleware/auth.middleware';

const prisma = new PrismaClient();

/**
 * GET /api/profile/me
 * Returns the full profile (User + AdminStore) of the authenticated user.
 */
export const getProfile = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ error: 'Unauthorized' });

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        user_type: true,
        created_at: true,
        adminstores: {
          select: {
            id: true,
            nom: true,
            prenom: true,
            phone: true,
          },
        },
      },
    });

    if (!user) return res.status(404).json({ error: 'User not found' });

    const adminstore = user.adminstores[0] ?? null;

    return res.json({
      id: user.id,
      email: user.email,
      user_type: user.user_type,
      created_at: user.created_at,
      nom: adminstore?.nom ?? '',
      prenom: adminstore?.prenom ?? '',
      phone: adminstore?.phone ?? '',
      adminstore_id: adminstore?.id ?? null,
    });
  } catch (error) {
    console.error('getProfile error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

/**
 * PUT /api/profile/me
 * Updates nom, prenom, phone (in AdminStore) and email (in User).
 */
export const updateProfile = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ error: 'Unauthorized' });

    const { nom, prenom, phone, email } = req.body;

    // Validate required fields
    if (!nom?.trim() || !prenom?.trim() || !email?.trim()) {
      return res.status(400).json({ error: 'Nom, prénom and email are required' });
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ error: 'Invalid email format' });
    }

    // Check email uniqueness (excluding current user)
    const emailTaken = await prisma.user.findFirst({
      where: { email, NOT: { id: userId } },
    });
    if (emailTaken) {
      return res.status(409).json({ error: 'This email is already used by another account' });
    }

    // Find existing adminstore record
    const adminstore = await prisma.adminStore.findFirst({
      where: { user_id: userId },
    });
    if (!adminstore) {
      return res.status(404).json({ error: 'AdminStore record not found' });
    }

    // Update both tables in a transaction
    const [updatedUser, updatedAdminStore] = await prisma.$transaction([
      prisma.user.update({
        where: { id: userId },
        data: { email: email.trim(), updated_at: new Date() },
        select: { id: true, email: true, user_type: true },
      }),
      prisma.adminStore.update({
        where: { id: adminstore.id },
        data: {
          nom: nom.trim(),
          prenom: prenom.trim(),
          phone: phone?.trim() ?? adminstore.phone,
        },
        select: { id: true, nom: true, prenom: true, phone: true },
      }),
    ]);

    return res.json({
      message: 'Profile updated successfully',
      id: updatedUser.id,
      email: updatedUser.email,
      user_type: updatedUser.user_type,
      nom: updatedAdminStore.nom,
      prenom: updatedAdminStore.prenom,
      phone: updatedAdminStore.phone,
      adminstore_id: updatedAdminStore.id,
    });
  } catch (error) {
    console.error('updateProfile error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

/**
 * PUT /api/profile/change-password
 * Verifies current password then updates to a new bcrypt-hashed password.
 */
export const changePassword = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ error: 'Unauthorized' });

    const { currentPassword, newPassword, confirmPassword } = req.body;

    if (!currentPassword || !newPassword || !confirmPassword) {
      return res.status(400).json({ error: 'All password fields are required' });
    }

    if (newPassword.length < 8) {
      return res.status(400).json({ error: 'New password must be at least 8 characters' });
    }

    if (newPassword !== confirmPassword) {
      return res.status(400).json({ error: 'New passwords do not match' });
    }

    // Fetch user with password hash
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, password: true },
    });
    if (!user) return res.status(404).json({ error: 'User not found' });

    // Verify current password
    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }

    // Prevent reusing the same password
    const isSame = await bcrypt.compare(newPassword, user.password);
    if (isSame) {
      return res.status(400).json({ error: 'New password must be different from your current password' });
    }

    // Hash and save
    const hashed = await bcrypt.hash(newPassword, 12);
    await prisma.user.update({
      where: { id: userId },
      data: { password: hashed, updated_at: new Date() },
    });

    return res.json({ message: 'Password changed successfully' });
  } catch (error) {
    console.error('changePassword error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};
