/**
 * seed-platform-admin.ts
 *
 * One-time bootstrap script to create the first SUPER_ADMIN account.
 * Run with:  npx ts-node src/seed-platform-admin.ts
 *
 * This script is safe to run multiple times — it checks whether
 * an admin already exists before creating one.
 */
import bcrypt from 'bcrypt';
import { PrismaClient } from '@prisma/client';
import dotenv from 'dotenv';

dotenv.config();

const prisma = new PrismaClient();

// ─── Change these credentials before running ──────────────────────────────────
const ADMIN_EMAIL    = 'admin@wic-store.com';
const ADMIN_PASSWORD = 'Admin@WIC2026!';   // min 8 chars, change after first login
const ADMIN_NAME     = 'Platform Admin';
// ──────────────────────────────────────────────────────────────────────────────

async function seed() {
  console.log('🔍  Checking for existing SUPER_ADMIN…');

  const existing = await (prisma.user.findFirst as any)({
    where: { role: 'SUPER_ADMIN' },
    select: { id: true, email: true },
  });

  if (existing) {
    console.log(`✅  SUPER_ADMIN already exists: ${existing.email} (id=${existing.id})`);
    console.log('    Nothing to do.');
    return;
  }

  console.log('🚀  No SUPER_ADMIN found. Creating one…');

  const hashedPassword = await bcrypt.hash(ADMIN_PASSWORD, 12);

  const admin = await (prisma.user.create as any)({
    data: {
      email: ADMIN_EMAIL,
      password: hashedPassword,
      role: 'SUPER_ADMIN',
      user_type: 'superadmin',
      name: ADMIN_NAME,
    },
    select: { id: true, email: true, role: true, user_type: true },
  });

  console.log('✅  SUPER_ADMIN created successfully:');
  console.log(`    id        : ${admin.id}`);
  console.log(`    email     : ${admin.email}`);
  console.log(`    role      : ${admin.role}`);
  console.log(`    user_type : ${admin.user_type}`);
  console.log(`    password  : ${ADMIN_PASSWORD}  ← change after first login`);
}

seed()
  .catch((err) => {
    console.error('❌  Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
