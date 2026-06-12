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

    // ✅ Delete any existing row for this store (no matter which template)
    await prisma.tempStore.deleteMany({
      where: { store_id: storeIdNum },
    });

    // ✅ Create a fresh row with the new template (always active)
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

    // Validate required fields
    if (!name || !address || !ville || !description || !categorie_id) {
      return res.status(400).json({
        message: "Name, address, ville, description and categorie_id are required",
      });
    }

    // Extract token and user ID (your existing logic is fine)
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

    // Find the admin store for this user
    const existAdminStore = await prisma.adminStore.findFirst({
      where: { user_id: userId },
    });
    if (!existAdminStore) {
      return res.status(400).json({ message: "Admin store not found for this user" });
    }

    // Verify the category exists
    const existCategorie = await prisma.categorie.findFirst({
      where: { id: Number(categorie_id) },
    });
    if (!existCategorie) {
      return res.status(400).json({ message: "Category not found" });
    }

    // Create the store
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

    // ✅ Use findMany to get all stores (not just first)
    const stores = await prisma.store.findMany({
      where: { adminstore_id: existAdminStore.id },
      include: {
        categorie: true,
      },
    });

    // Return array (empty array if none)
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

    // ✅ Use findFirst to get the specific store by ID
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
    const storeId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!storeId) return res.status(400).json({ error: 'Missing store ID' });
    
    // Convert to number if your store.id is Int
    const storeIdNum = parseInt(storeId, 10);
    if (isNaN(storeIdNum)) return res.status(400).json({ error: 'Invalid store ID' });

    const tempStore = await prisma.tempStore.findFirst({
      where: { store_id: storeIdNum, is_active: true },
      select: { template_id: true, color_config: true,json_config: true,data_config: true },   // only get the template_id and color_config
    });

    if (!tempStore) {
      // No active template – return null (not an error)
      return res.status(200).json({ templateId: null });
    }

    res.status(200).json({ templateId: tempStore.template_id ,message: 'Active template found for this store' ,design: tempStore.color_config,json_config: tempStore.json_config,data_config: tempStore.data_config});
  } catch (error) {
    console.error('Error retrieving template:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// ─── PUT /api/store/:id/design ────────────────────────────────────────────────
export const updateDesign = async (req: AuthRequest, res: Response) => {
  try {
    const storeId = parseInt(req.params.id as string, 10);
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }
    if (isNaN(storeId)) {
      return res.status(400).json({ success: false, message: 'Invalid store ID' });
    }

    const { designSettings } = req.body as UpdateDesignBody;

    if (!designSettings || typeof designSettings !== 'object' || Array.isArray(designSettings)) {
      return res.status(400).json({ success: false, message: 'designSettings must be a non-null object' });
    }

    const updated = await updateStoreDesign(userId, storeId, designSettings);

    return res.status(200).json({
      success: true,
      message: 'Design settings updated successfully',
      data: updated,
    });
  } catch (error: any) {
    console.error('updateDesign error:', error);
    const statusCode = error.statusCode ?? 500;
    const message = statusCode !== 500 ? error.message : 'Internal server error';
    return res.status(statusCode).json({ success: false, message });
  }
};

// ─── PUT /api/store/:id/layout ────────────────────────────────────────────────
export const updateLayout = async (req: AuthRequest, res: Response) => {
  try {
    const storeId = parseInt(req.params.id as string, 10);
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }
    if (isNaN(storeId)) {
      return res.status(400).json({ success: false, message: 'Invalid store ID' });
    }

    const { json_config } = req.body as UpdateLayoutBody;

    if (!json_config || typeof json_config !== 'object' || Array.isArray(json_config)) {
      return res.status(400).json({ success: false, message: 'json_config must be a non-null object' });
    }

    const updated = await updateStoreLayout(userId, storeId, json_config);

    return res.status(200).json({
      success: true,
      message: 'Layout updated successfully',
      data: updated,
    });
  } catch (error: any) {
    console.error('updateLayout error:', error);
    const statusCode = error.statusCode ?? 500;
    const message = statusCode !== 500 ? error.message : 'Internal server error';
    return res.status(statusCode).json({ success: false, message });
  }
};

// ─── PUT /api/store/:id/template ─────────────────────────────────────────────
export const updateTemplate = async (req: AuthRequest, res: Response) => {
  try {
    const storeId = parseInt(req.params.id as string, 10);
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }
    if (isNaN(storeId)) {
      return res.status(400).json({ success: false, message: 'Invalid store ID' });
    }

    const { template_id } = req.body as UpdateTemplateBody;

    if (!template_id || typeof template_id !== 'string' || template_id.trim().length === 0) {
      return res.status(400).json({ success: false, message: 'template_id is required' });
    }

    const tempStore = await updateStoreTemplate(userId, storeId, template_id.trim());

    return res.status(200).json({
      success: true,
      message: 'Template updated successfully',
      data: tempStore,
    });
  } catch (error: any) {
    console.error('updateTemplate error:', error);
    const statusCode = error.statusCode ?? 500;
    const message = statusCode !== 500 ? error.message : 'Internal server error';
    return res.status(statusCode).json({ success: false, message });
  }
};

// ─── GET /api/store/:id/subdomain ─────────────────────────────────────────────
export const getSubdomain = async (req: AuthRequest, res: Response) => {
  try {
    const storeId = parseInt(req.params.id as string, 10);
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });
    if (isNaN(storeId)) return res.status(400).json({ success: false, message: 'Invalid store ID' });

    const result = await getStoreSubdomain(userId, storeId);
    return res.status(200).json({ success: true, data: result });
  } catch (error: any) {
    const statusCode = error.statusCode ?? 500;
    return res.status(statusCode).json({ success: false, message: statusCode !== 500 ? error.message : 'Internal server error' });
  }
};

// ─── PUT /api/store/:id/subdomain ─────────────────────────────────────────────
export const setSubdomain = async (req: AuthRequest, res: Response) => {
  try {
    const storeId = parseInt(req.params.id as string, 10);
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });
    if (isNaN(storeId)) return res.status(400).json({ success: false, message: 'Invalid store ID' });

    const { subdomain } = req.body as UpdateSubdomainBody;
    if (!subdomain || typeof subdomain !== 'string') {
      return res.status(400).json({ success: false, message: 'subdomain is required' });
    }

    const result = await setStoreSubdomain(userId, storeId, subdomain);
    return res.status(200).json({
      success: true,
      message: 'Subdomain updated successfully',
      data: result,
    });
  } catch (error: any) {
    const statusCode = error.statusCode ?? 500;
    return res.status(statusCode).json({ success: false, message: statusCode !== 500 ? error.message : 'Internal server error' });
  }
};

// ─── GET /api/store/check-subdomain?subdomain=foo&excludeStoreId=3 ────────────
export const checkSubdomain = async (req: AuthRequest, res: Response) => {
  try {
    const { subdomain, excludeStoreId } = req.query as { subdomain?: string; excludeStoreId?: string };
    if (!subdomain) return res.status(400).json({ success: false, message: 'subdomain query param is required' });

    const excludeId = excludeStoreId ? parseInt(excludeStoreId, 10) : undefined;
    const result = await checkSubdomainAvailability(subdomain, isNaN(excludeId as number) ? undefined : excludeId);
    return res.status(200).json({ success: true, data: result });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

// ─── GET /api/store/:id/content ───────────────────────────────────────────────
export const getContent = async (req: AuthRequest, res: Response) => {
  try {
    const storeId = parseInt(req.params.id as string, 10);
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });
    if (isNaN(storeId)) return res.status(400).json({ success: false, message: 'Invalid store ID' });

    const result = await getStoreContent(userId, storeId);
    return res.status(200).json({ success: true, data: result });
  } catch (error: any) {
    const statusCode = error.statusCode ?? 500;
    return res.status(statusCode).json({ success: false, message: statusCode !== 500 ? error.message : 'Internal server error' });
  }
};

// ─── PUT /api/store/:id/content ───────────────────────────────────────────────
export const updateContent = async (req: AuthRequest, res: Response) => {
  try {
    const storeId = parseInt(req.params.id as string, 10);
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });
    if (isNaN(storeId)) return res.status(400).json({ success: false, message: 'Invalid store ID' });

    const { content } = req.body as UpdateContentBody;
    if (!content || typeof content !== 'object' || Array.isArray(content)) {
      return res.status(400).json({ success: false, message: 'content must be a non-null object' });
    }

    const result = await updateStoreContent(userId, storeId, content);
    return res.status(200).json({
      success: true,
      message: 'Store content updated successfully',
      data: result,
    });
  } catch (error: any) {
    const statusCode = error.statusCode ?? 500;
    return res.status(statusCode).json({ success: false, message: statusCode !== 500 ? error.message : 'Internal server error' });
  }
};

// ─── GET /api/public/store/:subdomain — NO AUTH ───────────────────────────────
export const getPublicStore = async (req: AuthRequest, res: Response) => {
  try {
    const subdomain = Array.isArray(req.params.subdomain) ? req.params.subdomain[0] : req.params.subdomain;
    if (!subdomain) return res.status(400).json({ success: false, message: 'subdomain is required' });

    const data = await getPublicStoreBySubdomain(subdomain);
    return res.status(200).json({ success: true, data });
  } catch (error: any) {
    const statusCode = error.statusCode ?? 500;
    return res.status(statusCode).json({ success: false, message: statusCode !== 500 ? error.message : 'Internal server error' });
  }
};
