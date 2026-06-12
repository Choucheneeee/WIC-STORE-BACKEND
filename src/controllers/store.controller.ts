import { Response } from "express";
import { PrismaClient } from "@prisma/client";
import { AuthRequest } from "../middleware/auth.middleware";
import jwt from "jsonwebtoken";
import {
  updateStoreDesign,
  updateStoreLayout,
  updateStoreTemplate,
  getStoreSubdomain,
  setStoreSubdomain,
  checkSubdomainAvailability,
  getStoreContent,
  updateStoreContent,
  getPublicStoreBySubdomain,
} from "../services/store.service";
import {
  UpdateDesignBody,
  UpdateLayoutBody,
  UpdateTemplateBody,
  UpdateSubdomainBody,
  UpdateContentBody,
} from "../types/store.types";

const prisma = new PrismaClient();

export const selectstoretemplate = async (req: AuthRequest, res: Response) => {
  try {
    const templateId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const { store_id } = req.body;
    const token = req.header("Authorization")?.replace("Bearer ", "") || "";
    let userId: number | null = null;
    const decoded: any = jwt.verify(token, process.env.JWT_SECRET || "SUPER_SECRET_KEY");
    userId = decoded.id;

    if (!userId) return res.status(401).json({ error: 'Unauthorized' });
    if (!templateId || !store_id) return res.status(400).json({ error: 'Missing required fields' });

    const storeIdNum = parseInt(store_id, 10);
    if (isNaN(storeIdNum)) return res.status(400).json({ error: 'Invalid store_id' });

    const adminstore = await prisma.adminStore.findFirst({ where: { user_id: userId } });
    if (!adminstore) return res.status(403).json({ error: 'Only store administrators can select templates' });

    const store = await prisma.store.findFirst({
      where: { id: storeIdNum, adminstore_id: adminstore.id },
    });
    if (!store) return res.status(404).json({ error: 'Store not found or access denied' });

    const template = await prisma.template.findUnique({ where: { id: templateId } });
    if (!template) return res.status(404).json({ error: 'Template not found' });

    // Delete any existing row for this store (no matter which template)
    await prisma.tempStore.deleteMany({
      where: { store_id: storeIdNum },
    });

    // Create a fresh row with the new template (always active)
    const tempStore = await prisma.tempStore.create({
      data: {
        store_id: storeIdNum,
        template_id: templateId,
        json_config: template.json_config || {},
        data_config: template.demo_data || {},
        color_config: template.design || {},
        is_active: true,
      },
    });

    res.status(200).json({
      message: 'Template applied successfully (only one row per store)',
      data: tempStore,
    });
  } catch (error) {
    console.error('Error selecting template:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const createStore = async (req: AuthRequest, res: Response) => {
  try {
    const { name, address, ville, description, latitude, longitude, phone, categorie_id } = req.body;

    if (!name || !address || !ville || !description || !categorie_id) {
      return res.status(400).json({
        message: "Name, address, ville, description and categorie_id are required",
      });
    }

    const token = req.header("Authorization")?.replace("Bearer ", "");
    let userId: number | null = null;
    if (token) {
      try {
        const decoded: any = jwt.verify(token, process.env.JWT_SECRET || "SUPER_SECRET_KEY");
        userId = decoded.id;
      } catch (err) {
        console.error("Token verification failed:", err);
        return res.status(401).json({ message: "Invalid token" });
      }
    }

    if (!userId) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const existAdminStore = await prisma.adminStore.findFirst({
      where: { user_id: userId },
    });
    if (!existAdminStore) {
      return res.status(400).json({ message: "Admin store not found for this user" });
    }

    const existCategorie = await prisma.categorie.findFirst({
      where: { id: Number(categorie_id) },
    });
    if (!existCategorie) {
      return res.status(400).json({ message: "Category not found" });
    }

    const store = await prisma.store.create({
      data: {
        name,
        address,
        ville,
        description,
        phone,
        latitude: latitude ? parseFloat(latitude) : null,
        longitude: longitude ? parseFloat(longitude) : null,
        adminstore: { connect: { id: existAdminStore.id } },
        categorie: { connect: { id: Number(categorie_id) } },
      },
    });

    return res.status(201).json({
      message: "Store created successfully ✅",
      store: {
        id: store.id,
        name: store.name,
        is_active: store.is_active,
        phone: store.phone,
        address: store.address,
      },
    });
  } catch (error: any) {
    console.error("createStore error:", error);
    return res.status(500).json({ message: "Server error", error: error.message });
  }
};


export const mystore = async (req: AuthRequest, res: Response) => {
  try {
    const token = req.header("Authorization")?.replace("Bearer ", "");
    let userId: number | null = null;
    if (token) {
      try {
        const decoded: any = jwt.verify(token, process.env.JWT_SECRET || "SUPER_SECRET_KEY");
        userId = decoded.id;
      } catch (err) {
        console.error("Token verification failed:", err);
        return res.status(401).json({ message: "Invalid token" });
      }
    }
    if (!userId) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const existAdminStore = await prisma.adminStore.findFirst({
      where: { user_id: userId },
    });
    if (!existAdminStore) {
      return res.status(400).json({ message: "Admin store not found for this user" });
    }

    const stores = await prisma.store.findMany({
      where: { adminstore_id: existAdminStore.id },
      include: {
        categorie: true,
      },
    });

    return res.json(stores);
  } catch (error) {
    console.error("mystore error:", error);
    return res.status(500).json({ message: "Server error", error: error });
  }
};

export const storebyid = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const token = req.header("Authorization")?.replace("Bearer ", "");
    let userId: number | null = null;
    if (token) {
      try {
        const decoded: any = jwt.verify(token, process.env.JWT_SECRET || "SUPER_SECRET_KEY");
        userId = decoded.id;
      }
      catch (err) {
        console.error("Token verification failed:", err);
        return res.status(401).json({ message: "Invalid token" });
      }
    }
    if (!userId) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const existAdminStore = await prisma.adminStore.findFirst({
      where: { user_id: userId },
    });
    if (!existAdminStore) {
      return res.status(400).json({ message: "Admin store not found for this user" });
    }

    const store = await prisma.store.findFirst({
      where: { id: Number(id), adminstore_id: existAdminStore.id },
      include: {
        categorie: true,
      },
    });

    if (!store) {
      return res.status(404).json({ message: "Store not found" });
    }

    return res.json(store);
  } catch (error) {
    console.error("storebyid error:", error);
    return res.status(500).json({ message: "Server error", error: error });
  }
};

export const getstoretemplate = async (req: AuthRequest, res: Response) => {
  try {
    const storeId = String(req.params.id);
    if (!storeId) return res.status(400).json({ error: 'Missing store ID' });

    const storeIdNum = parseInt(storeId, 10);
    if (isNaN(storeIdNum)) return res.status(400).json({ error: 'Invalid store ID' });

    const tempStore = await prisma.tempStore.findFirst({
      where: { store_id: storeIdNum, is_active: true },
      select: { template_id: true, color_config: true, json_config: true, data_config: true },
    });

    if (!tempStore) {
      return res.status(200).json({ templateId: null });
    }

    res.status(200).json({
      templateId: tempStore.template_id,
      message: 'Active template found for this store',
      design: tempStore.color_config,
      json_config: tempStore.json_config,
      data_config: tempStore.data_config,
    });
  } catch (error) {
    console.error('Error retrieving template:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

/**
 * GET /api/store/:id/storefront
 * Public endpoint — returns everything needed to render the store's published site.
 * No authentication required (the storefront is public).
 */
export const getStorefront = async (req: AuthRequest, res: Response) => {
  try {
    const storeId = parseInt(String(req.params.id), 10);
    if (isNaN(storeId)) {
      return res.status(400).json({ error: 'Invalid store ID' });
    }

    // 1. Load the store with its category
    const store = await prisma.store.findUnique({
      where: { id: storeId },
      include: { categorie: true },
    });

    if (!store) {
      return res.status(404).json({ error: 'Store not found' });
    }

    // 2. Load the active TempStore (template config + design)
    const tempStore = await prisma.tempStore.findFirst({
      where: { store_id: storeId, is_active: true },
      include: {
        template: {
          select: {
            id: true,
            name: true,
            display_name: true,
            template_key: true,
            json_config: true,
            demo_data: true,
            design: true,
            preview_image: true,
          },
        },
      },
    });

    // 3. Load products for this store
    const products = await prisma.product.findMany({
      where: { store_id: storeId },
      orderBy: { created_at: 'desc' },
    });

    // 4. Build the response
    return res.status(200).json({
      store: {
        id: store.id,
        name: store.name,
        description: store.description,
        address: store.address,
        ville: store.ville,
        phone: store.phone,
        latitude: store.latitude,
        longitude: store.longitude,
        is_active: store.is_active,
        categorie: store.categorie,
      },
      tempStore: tempStore
        ? {
            id: tempStore.id,
            template_id: tempStore.template_id,
            json_config: tempStore.json_config,
            data_config: tempStore.data_config,
            color_config: tempStore.color_config,
            is_active: tempStore.is_active,
            subdomain: tempStore.subdomain,
            template: tempStore.template,
          }
        : null,
      products,
    });
  } catch (error) {
    console.error('getStorefront error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

/**
 * PATCH /api/store/:id/design
 * Sauvegarde designSettings dans color_config du TempStore actif.
 * Le body peut être { designSettings: {...} } ou directement l'objet DesignSettings.
 */
export const saveDesign = async (req: AuthRequest, res: Response) => {
  try {
    const storeId = parseInt(String(req.params.id), 10);
    if (isNaN(storeId)) return res.status(400).json({ error: 'Invalid store ID' });

    // Vérifier que l'utilisateur possède ce store
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ error: 'Unauthorized' });

    const adminStore = await prisma.adminStore.findFirst({ where: { user_id: userId } });
    if (!adminStore) return res.status(403).json({ error: 'Not an admin store account' });

    const storeExists = await prisma.store.findFirst({
      where: { id: storeId, adminstore_id: adminStore.id },
    });
    if (!storeExists) return res.status(404).json({ error: 'Store not found or access denied' });

    // Trouver le TempStore actif
    const tempStore = await prisma.tempStore.findFirst({
      where: { store_id: storeId, is_active: true },
    });
    if (!tempStore) return res.status(404).json({ error: 'No active template found for this store' });

    // Construire color_config : on accepte { designSettings } ou l'objet brut
    const body = req.body;
    const colorConfig = body.designSettings
      ? { designSettings: body.designSettings }
      : { designSettings: body };

    const updated = await prisma.tempStore.update({
      where: { id: tempStore.id },
      data: { color_config: colorConfig },
    });

    return res.status(200).json({
      success: true,
      message: 'Design saved successfully',
      color_config: updated.color_config,
    });
  } catch (error) {
    console.error('saveDesign error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

/**
 * PATCH /api/store/:id/layout
 * Sauvegarde json_config (sections) dans le TempStore actif.
 * Le body doit être { json_config: {...} }.
 */
export const saveLayout = async (req: AuthRequest, res: Response) => {
  try {
    const storeId = parseInt(String(req.params.id), 10);
    if (isNaN(storeId)) return res.status(400).json({ error: 'Invalid store ID' });

    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ error: 'Unauthorized' });

    const adminStore = await prisma.adminStore.findFirst({ where: { user_id: userId } });
    if (!adminStore) return res.status(403).json({ error: 'Not an admin store account' });

    const storeExists = await prisma.store.findFirst({
      where: { id: storeId, adminstore_id: adminStore.id },
    });
    if (!storeExists) return res.status(404).json({ error: 'Store not found or access denied' });

    // Trouver le TempStore actif
    const tempStore = await prisma.tempStore.findFirst({
      where: { store_id: storeId, is_active: true },
    });
    if (!tempStore) return res.status(404).json({ error: 'No active template found for this store' });

    const { json_config } = req.body;
    if (!json_config) return res.status(400).json({ error: 'json_config is required' });

    const updated = await prisma.tempStore.update({
      where: { id: tempStore.id },
      data: { json_config },
    });

    return res.status(200).json({
      success: true,
      message: 'Layout saved successfully',
      json_config: updated.json_config,
    });
  } catch (error) {
    console.error('saveLayout error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};
