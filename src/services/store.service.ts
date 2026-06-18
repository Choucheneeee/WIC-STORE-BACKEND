import prisma from '../db';
import { Prisma } from '@prisma/client';
import type { StoreContent } from '../types/store.types';

// ─── Subdomain validation ──────────────────────────────────────────────────────
const SUBDOMAIN_REGEX = /^[a-z0-9]([a-z0-9-]{1,48}[a-z0-9])?$/;

const RESERVED_SUBDOMAINS = new Set([
  'admin', 'api', 'www', 'mail', 'ftp', 'app', 'dashboard', 'login',
  'register', 'superadmin', 'support', 'help', 'dev', 'test',
  'static', 'cdn', 'assets', 'blog', 'shop', 'store', 'wic', 'wicstore',
]);

export function validateSubdomain(value: string): string | null {
  if (!value || typeof value !== 'string') return 'Subdomain is required';
  const s = value.toLowerCase().trim();
  if (s.length < 3) return 'Subdomain must be at least 3 characters';
  if (s.length > 50) return 'Subdomain must be at most 50 characters';
  if (!SUBDOMAIN_REGEX.test(s)) return 'Subdomain may only contain lowercase letters, numbers, and hyphens. Cannot start or end with a hyphen.';
  if (RESERVED_SUBDOMAINS.has(s)) return `"${s}" is a reserved word and cannot be used as a subdomain`;
  return null; // valid
}

// ─── Shared helper ────────────────────────────────────────────────────────────
/**
 * Verify the user owns the store (via AdminStore relation).
 * Returns the active TempStore row or throws a typed error.
 */
async function getActiveTempStore(userId: number, storeId: number) {
  // Confirm the store belongs to this admin
  const adminStore = await prisma.adminStore.findFirst({
    where: { user_id: userId },
    include: { stores: { where: { id: storeId } } },
  });

  if (!adminStore || adminStore.stores.length === 0) {
    const err: any = new Error('Store not found or access denied');
    err.statusCode = 403;
    throw err;
  }

  const tempStore = await prisma.tempStore.findFirst({
    where: { store_id: storeId, is_active: true },
  });

  if (!tempStore) {
    const err: any = new Error('No active template found for this store. Apply a template first.');
    err.statusCode = 404;
    throw err;
  }

  return tempStore;
}

// ─── PUT /api/store/:id/design ────────────────────────────────────────────────
/**
 * Update TempStore.color_config with the new design settings.
 * The frontend sends { designSettings: { colors, typography, ... } }.
 * We store it as { designSettings: ... } so the existing read code
 * (data.design?.designSettings) keeps working without changes.
 */
export async function updateStoreDesign(userId: number, storeId: number, designSettings: any) {
  console.log('[updateStoreDesign] start for storeId:', storeId);
  console.log('[updateStoreDesign] received designSettings:', JSON.stringify(designSettings, null, 2));

  // Verify admin ownership
  const adminStore = await prisma.adminStore.findFirst({ where: { user_id: userId } });
  if (!adminStore) {
    const err = new Error('Admin store not found');
    (err as any).statusCode = 403;
    throw err;
  }

  const store = await prisma.store.findFirst({
    where: { id: storeId, adminstore_id: adminStore.id },
  });
  if (!store) {
    const err = new Error('Store not found or access denied');
    (err as any).statusCode = 404;
    throw err;
  }

  // Find active tempStore
  const tempStore = await prisma.tempStore.findFirst({
    where: { store_id: storeId, is_active: true },
  });
  if (!tempStore) {
    const err = new Error('No active template found for this store. Apply a template first.');
    (err as any).statusCode = 404;
    throw err;
  }

  console.log('[updateStoreDesign] existing color_config:', tempStore.color_config);

  // Prepare new color_config – always store as { designSettings: {...} }
  const newColorConfig = {
    designSettings: designSettings,
  };

  // Update the tempStore (updated_at is handled automatically by @updatedAt)
  const updated = await prisma.tempStore.update({
    where: { id: tempStore.id },
    data: {
      color_config: newColorConfig as any,
    },
  });

  console.log('[updateStoreDesign] updated color_config:', updated.color_config);
  return updated;
}

// ─── PUT /api/store/:id/layout ────────────────────────────────────────────────
/**
 * Replace TempStore.json_config with the updated layout.
 * The frontend sends { json_config: { pages: { home: { sections: [...] } } } }.
 */
export async function updateStoreLayout(
  userId: number,
  storeId: number,
  jsonConfig: Record<string, unknown>
): Promise<{ id: number; json_config: unknown }> {
  const tempStore = await getActiveTempStore(userId, storeId);

  const updated = await prisma.tempStore.update({
    where: { id: tempStore.id },
    data: {
      json_config: jsonConfig as Prisma.InputJsonValue,
      updated_at: new Date(),
    },
    select: { id: true, json_config: true },
  });

  return updated;
}

// ─── PUT /api/store/:id/template ─────────────────────────────────────────────
/**
 * Replace the active template for a store.
 * Reuses the same logic as selectstoretemplate in store.controller.ts:
 *   1. Verify admin owns the store
 *   2. Verify the template exists
 *   3. Delete the existing TempStore row(s) for this store
 *   4. Create a fresh TempStore row with the new template's config
 *
 * This avoids duplicating code in the controller — the controller just
 * calls this service function.
 */
export async function updateStoreTemplate(
  userId: number,
  storeId: number,
  templateId: string
): Promise<{ id: number; template_id: string; store_id: number }> {
  // 1. Verify the admin owns this store
  const adminStore = await prisma.adminStore.findFirst({
    where: { user_id: userId },
    include: { stores: { where: { id: storeId } } },
  });

  if (!adminStore || adminStore.stores.length === 0) {
    const err: any = new Error('Store not found or access denied');
    err.statusCode = 403;
    throw err;
  }

  // 2. Verify the template exists and is active
  const template = await prisma.template.findUnique({
    where: { id: templateId },
  });

  if (!template) {
    const err: any = new Error('Template not found');
    err.statusCode = 404;
    throw err;
  }

  if (!template.is_active) {
    const err: any = new Error('Template is not available');
    err.statusCode = 400;
    throw err;
  }

  // 3. Delete existing TempStore rows for this store (one store = one active template)
  await prisma.tempStore.deleteMany({
    where: { store_id: storeId },
  });

  // 4. Create fresh TempStore with the new template's default config
  const tempStore = await prisma.tempStore.create({
    data: {
      store_id: storeId,
      template_id: templateId,
      json_config: (template.json_config ?? {}) as Prisma.InputJsonValue,
      data_config: (template.demo_data ?? {}) as Prisma.InputJsonValue,
      color_config: (template.design ?? Prisma.JsonNull) as Prisma.InputJsonValue,
      is_active: true,
    },
    select: { id: true, template_id: true, store_id: true },
  });

  return tempStore;
}

// ─── Shared ownership helper (no TempStore required) ─────────────────────────
async function verifyStoreOwnership(userId: number, storeId: number) {
  const adminStore = await prisma.adminStore.findFirst({
    where: { user_id: userId },
    include: { stores: { where: { id: storeId } } },
  });
  if (!adminStore || adminStore.stores.length === 0) {
    const err: any = new Error('Store not found or access denied');
    err.statusCode = 403;
    throw err;
  }
  return adminStore.stores[0];
}

// ─── GET /api/store/:id/subdomain ─────────────────────────────────────────────
export async function getStoreSubdomain(
  userId: number,
  storeId: number
): Promise<{ subdomain: string | null }> {
  const store = await verifyStoreOwnership(userId, storeId);
  return { subdomain: (store as any).subdomain ?? null };
}

// ─── POST/PUT /api/store/:id/subdomain ────────────────────────────────────────
export async function setStoreSubdomain(
  userId: number,
  storeId: number,
  subdomain: string
): Promise<{ subdomain: string | null }> {
  const normalised = subdomain.toLowerCase().trim();

  // Validate format
  const error = validateSubdomain(normalised);
  if (error) {
    const err: any = new Error(error);
    err.statusCode = 400;
    throw err;
  }

  // Confirm ownership
  await verifyStoreOwnership(userId, storeId);

  // Check uniqueness (exclude this store itself so updates work)
  const conflict = await prisma.store.findFirst({
    where: { subdomain: normalised, NOT: { id: storeId } },
    select: { id: true },
  });
  if (conflict) {
    const err: any = new Error('This subdomain is already taken');
    err.statusCode = 409;
    throw err;
  }

  const updated = await prisma.store.update({
    where: { id: storeId },
    data: { subdomain: normalised },
    select: { subdomain: true },
  });

  return { subdomain: updated.subdomain };
}

// ─── GET /api/store/check-subdomain ──────────────────────────────────────────
export async function checkSubdomainAvailability(
  subdomain: string,
  excludeStoreId?: number
): Promise<{ available: boolean; error?: string }> {
  const normalised = subdomain.toLowerCase().trim();
  const validationError = validateSubdomain(normalised);
  if (validationError) return { available: false, error: validationError };

  const where: any = { subdomain: normalised };
  if (excludeStoreId) where.NOT = { id: excludeStoreId };

  const existing = await prisma.store.findFirst({
    where,
    select: { id: true },
  });

  return { available: !existing };
}

// ─── GET /api/store/:id/content ───────────────────────────────────────────────
export async function getStoreContent(
  userId: number,
  storeId: number
): Promise<{ content: StoreContent }> {
  const store = await verifyStoreOwnership(userId, storeId);
  const raw = (store as any).content;
  return { content: (raw as StoreContent) || {} };
}

// ─── PUT /api/store/:id/content ───────────────────────────────────────────────
export async function updateStoreContent(
  userId: number,
  storeId: number,
  incoming: StoreContent
): Promise<{ content: StoreContent }> {
  const store = await verifyStoreOwnership(userId, storeId);

  // Merge with existing content so a partial update doesn't wipe other fields
  const existing = ((store as any).content as StoreContent) || {};
  const merged: StoreContent = {
    store: { ...existing.store, ...incoming.store },
    hero: { ...existing.hero, ...incoming.hero },
    about: { ...existing.about, ...incoming.about },
    footer: { ...existing.footer, ...incoming.footer },
    contact: { ...existing.contact, ...incoming.contact },
  };

  const updated = await prisma.store.update({
    where: { id: storeId },
    data: { content: merged as Prisma.InputJsonValue },
    select: { content: true },
  });

  return { content: updated.content as StoreContent };
}

// ─── GET /api/public/store/:subdomain ─────────────────────────────────────────
/**
 * Public endpoint — no auth required.
 * Returns everything the storefront renderer needs: store identity, content,
 * active template config, and the category (for theme lookup).
 */
export async function getPublicStoreBySubdomain(subdomain: string) {
  const normalised = subdomain.toLowerCase().trim();

  const store = await prisma.store.findUnique({
    where: { subdomain: normalised },
    select: {
      id: true,
      name: true,
      subdomain: true,
      description: true,
      phone: true,
      address: true,
      ville: true,
      latitude: true,
      longitude: true,
      is_active: true,
      content: true,
      categorie: {
        select: { id: true, nom: true },
      },
      tempstores: {
        where: { is_active: true },
        take: 1,
        select: {
          id: true,
          logo: true,
          json_config: true,
          data_config: true,
          color_config: true,
          template: {
            select: {
              id: true,
              name: true,
              display_name: true,
              template_key: true,
              category_id: true,
            },
          },
        },
      },
    },
  });

  if (!store) {
    const err: any = new Error('Store not found');
    err.statusCode = 404;
    throw err;
  }

  if (!store.is_active) {
    const err: any = new Error('This store is not currently available');
    err.statusCode = 403;
    throw err;
  }

  const activeTheme = store.tempstores[0] ?? null;

  // ── Fetch products and categories ──────────────────────────────────────────
  const products = await prisma.product.findMany({
    where: { store_id: store.id },
    include: { category: true },
    orderBy: { created_at: 'desc' },
  });

  const formattedProducts = products.map(p => ({
    id: p.id,
    name: p.name,
    description: p.description,
    price: Number(p.price),
    stock: p.stock,
    image: p.image,
    category: p.category ? { id: p.category.id, name: p.category.name } : null,
  }));

  // ── Fetch store categories with their products ─────────────────────────────
  const storeCategories = await prisma.storeCategory.findMany({
    where: { store_id: store.id },
    include: { products: true },
  });

  // ── Build menu_categories ──────────────────────────────────────────────────
  const menuCategories: any[] = [];

  storeCategories.forEach(cat => {
    const items = cat.products.map(p => ({
      name: p.name,
      description: p.description || '',
      price: `${Number(p.price)} TND`,   // you could make this dynamic per store
    }));
    if (items.length > 0) {
      menuCategories.push({
        name: cat.name,
        leftImage: null,   // could be extended with a category image field
        rightImage: null,
        items,
      });
    }
  });

  // Add uncategorized products (if any)
  const uncategorized = products.filter(p => !p.category_id);
  if (uncategorized.length > 0) {
    menuCategories.push({
      name: 'Menu',
      leftImage: null,
      rightImage: null,
      items: uncategorized.map(p => ({
        name: p.name,
        description: p.description || '',
        price: `${Number(p.price)} TND`,
      })),
    });
  }

  // ── Inject products and menu_categories into data_config ──────────────────
  const dataConfig = (activeTheme?.data_config as any) || {};
  dataConfig.products = {
    ...(dataConfig.products || {}),
    items: formattedProducts,
  };
  dataConfig.featured_products = formattedProducts;
  dataConfig.coffees = formattedProducts;
  dataConfig.menu_categories = menuCategories;   // <-- now injected

  // ── Build response ──────────────────────────────────────────────────────────
  return {
    id: store.id,
    name: store.name,
    subdomain: store.subdomain,
    description: store.description,
    phone: store.phone,
    address: store.address,
    ville: store.ville,
    latitude: store.latitude,
    longitude: store.longitude,
    content: store.content,
    categorie: store.categorie,
    theme: activeTheme
      ? {
          id: activeTheme.id,
          logo: activeTheme.logo,
          json_config: activeTheme.json_config,
          data_config: dataConfig,
          color_config: activeTheme.color_config,
          template: activeTheme.template,
        }
      : null,
  };
}
