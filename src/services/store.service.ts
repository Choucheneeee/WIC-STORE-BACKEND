import prisma from '../db';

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
export async function updateStoreDesign(
  userId: number,
  storeId: number,
  designSettings: Record<string, unknown>
): Promise<{ id: number; color_config: unknown }> {
  const tempStore = await getActiveTempStore(userId, storeId);

  const updated = await prisma.tempStore.update({
    where: { id: tempStore.id },
    data: {
      // Wrap in the envelope shape the frontend already expects when reading back
      color_config: { designSettings },
      updated_at: new Date(),
    },
    select: { id: true, color_config: true },
  });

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
      json_config: jsonConfig,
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
      json_config: (template.json_config as Record<string, unknown>) || {},
      data_config: (template.demo_data as Record<string, unknown>) || {},
      color_config: (template.design as Record<string, unknown>) || {},
      is_active: true,
    },
    select: { id: true, template_id: true, store_id: true },
  });

  return tempStore;
}
