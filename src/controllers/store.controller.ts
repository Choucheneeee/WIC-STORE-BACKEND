import { Response } from "express";
import prisma from "../db";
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

    if (!store) return res.status(404).json({ message: "Store not found" });

  // Fetch active tempStore to get design config
  const tempStore = await prisma.tempStore.findFirst({
    where: { store_id: store.id, is_active: true },
    select: { color_config: true, template_id: true, data_config: true }
  });

  // Return store data with added fields
  const storeWithDesign = {
    ...store,
    color_config: tempStore?.color_config || null,
    data_config: tempStore?.data_config || null,
    template_id: tempStore?.template_id || null
  };

  return res.json(storeWithDesign);
  } catch (error) {
    console.error("storebyid error:", error);
    return res.status(500).json({ message: "Server error", error: error });
  }
}


// GET /api/store/:id/design
// GET /api/store/:id/design
export const getDesign = async (req: AuthRequest, res: Response) => {
  try {
    const storeId = parseInt(req.params.id as string, 10);
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });
    if (isNaN(storeId)) return res.status(400).json({ success: false, message: 'Invalid store ID' });

    const tempStore = await prisma.tempStore.findFirst({
      where: { store_id: storeId, is_active: true },
      select: { color_config: true }
    });

    // Fallback default design if none exists
    const defaultDesign = {
      colors: { primary: '#1A4D8C', secondary: '#FF6B6B', background: '#FFFFFF', text: '#334155', textLight: '#64748B', border: '#E2E8F0' },
      typography: { headingFont: "'Inter', sans-serif", bodyFont: "'Inter', sans-serif", baseFontSize: '16px', headingWeights: { h1: 800, h2: 700, h3: 600 } },
      spacing: { containerMaxWidth: '1200px', sectionPaddingTop: '80px', sectionPaddingBottom: '80px', gutter: '24px' },
      effects: { boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)', transition: 'all 0.25s ease', borderRadius: '8px' },
      buttons: {
        primary: { padding: '12px 28px', textColor: '#FFFFFF', borderRadius: '9999px', backgroundColor: '#1A4D8C' },
        secondary: { padding: '10px 24px', textColor: '#1A4D8C', borderRadius: '8px', backgroundColor: '#EBF2FC' },
        outline: { padding: '10px 24px', textColor: '#1A4D8C', borderRadius: '8px', borderColor: '#1A4D8C', backgroundColor: 'transparent' }
      }
    };

    if (!tempStore || !tempStore.color_config) {
      return res.status(200).json({ success: true, data: defaultDesign });
    }

    // Assume color_config stores { designSettings: {...} } or just the settings object
    let designSettings = tempStore.color_config as any;
    if (designSettings.designSettings) designSettings = designSettings.designSettings;

    res.status(200).json({ success: true, data: designSettings });
  } catch (error) {
    console.error('getDesign error:', error);
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

export const getstoretemplate = async (req: AuthRequest, res: Response) => {
  try {
    const storeId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!storeId) return res.status(400).json({ error: 'Missing store ID' });
    const storeIdNum = parseInt(storeId, 10);
    if (isNaN(storeIdNum)) return res.status(400).json({ error: 'Invalid store ID' });

    const tempStore = await prisma.tempStore.findFirst({
      where: { store_id: storeIdNum, is_active: true },
      select: {
        template_id: true,
        color_config: true,
        json_config: true,
        data_config: true,
      },
    });

    if (!tempStore) {
      return res.status(200).json({ templateId: null });
    }

    // Fetch store's products (with category)
    const products = await prisma.product.findMany({
      where: { store_id: storeIdNum },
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

    // 1. Fetch store categories with their products
    const storeCategories = await prisma.storeCategory.findMany({
      where: { store_id: storeIdNum },
      include: { products: true },
    });

    // 2. Build menu_categories array
    const menuCategories: any[] = [];

    storeCategories.forEach(cat => {
      const items = cat.products.map(p => ({
        name: p.name,
        description: p.description || '',
        price: `${Number(p.price)} TND`,   // format as needed
      }));
      if (items.length > 0) {
        menuCategories.push({
          name: cat.name,
          leftImage: null,   // you could add an 'image' field to StoreCategory later
          rightImage: null,
          items,
        });
      }
    });

    // 3. Add uncategorized products (if any)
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

    // 4. Cast data_config to object and inject all product‑related data
    const dataConfig = (tempStore.data_config as any) || {};
    dataConfig.products = {
      ...(dataConfig.products || {}),
      items: formattedProducts,
    };
    dataConfig.featured_products = formattedProducts;
    dataConfig.coffees = formattedProducts;
    dataConfig.menu_categories = menuCategories;   // <-- new injection

    return res.status(200).json({
      templateId: tempStore.template_id,
      design: tempStore.color_config,
      json_config: tempStore.json_config,
      data_config: dataConfig,
    });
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


// Update specific image paths inside data_config of the active TempStore
export const updateTempStoreImages = async (req: AuthRequest, res: Response) => {
  try {
    const storeId = parseInt(req.params.id as string, 10);
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });
    if (isNaN(storeId)) return res.status(400).json({ success: false, message: 'Invalid store ID' });

    const { imageUpdates } = req.body; // { "hero.image": "new-url", ... }

    // Verify ownership
    const adminStore = await prisma.adminStore.findFirst({ where: { user_id: userId } });
    if (!adminStore) return res.status(403).json({ success: false, message: 'Access denied' });
    const store = await prisma.store.findFirst({ where: { id: storeId, adminstore_id: adminStore.id } });
    if (!store) return res.status(404).json({ success: false, message: 'Store not found' });

    const tempStore = await prisma.tempStore.findFirst({
      where: { store_id: storeId, is_active: true },
    });
    if (!tempStore) return res.status(404).json({ success: false, message: 'No active template found' });

    const newDataConfig = JSON.parse(JSON.stringify(tempStore.data_config || {}));

    for (const [path, newUrl] of Object.entries(imageUpdates)) {
      const parts = path.split('.');
      let target = newDataConfig;
      for (let i = 0; i < parts.length - 1; i++) {
        if (!target[parts[i]]) target[parts[i]] = {};
        target = target[parts[i]];
      }
      const lastKey = parts[parts.length - 1];
      // Handle array indices like "hero_slides[0].image"
      if (lastKey.includes('[')) {
        // e.g. "hero_slides[0].image" → access array[0].image
        // We'll use a simpler approach: parse path manually
        // For simplicity, we'll just set it via dot notation with bracket handling.
        // But since we're using dot notation, we'll handle arrays separately.
        // Let's use a more robust setter.
        // We'll use the set function recursively.
        const setValue = (obj: any, pathParts: string[], val: any) => {
          const current = pathParts.shift()!;
          if (pathParts.length === 0) {
            obj[current] = val;
            return;
          }
          // If current contains array index, e.g. "hero_slides[0]"
          const match = current.match(/^(.+)\[(\d+)\]$/);
          if (match) {
            const arrName = match[1];
            const idx = parseInt(match[2], 10);
            if (!obj[arrName]) obj[arrName] = [];
            if (!obj[arrName][idx]) obj[arrName][idx] = {};
            setValue(obj[arrName][idx], pathParts, val);
          } else {
            if (!obj[current]) obj[current] = {};
            setValue(obj[current], pathParts, val);
          }
        };
        setValue(newDataConfig, path.split('.'), newUrl);
      } else {
        if (target[lastKey] !== undefined) {
          target[lastKey] = newUrl;
        }
      }
    }


    await prisma.tempStore.update({
      where: { id: tempStore.id },
      data: { data_config: newDataConfig },
    });

    return res.status(200).json({ success: true, message: 'Images updated' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
};




export const updateDataConfig = async (req: AuthRequest, res: Response) => {
  try {
    const storeId = parseInt(req.params.id as string, 10);
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });
    if (isNaN(storeId)) return res.status(400).json({ success: false, message: 'Invalid store ID' });

    const { updates } = req.body; // { "hero.title": "new title", "footer.description": "new desc" }

    const adminStore = await prisma.adminStore.findFirst({ where: { user_id: userId } });
    if (!adminStore) return res.status(403).json({ success: false, message: 'Access denied' });
    const store = await prisma.store.findFirst({ where: { id: storeId, adminstore_id: adminStore.id } });
    if (!store) return res.status(404).json({ success: false, message: 'Store not found' });

    const tempStore = await prisma.tempStore.findFirst({
      where: { store_id: storeId, is_active: true },
    });
    if (!tempStore) return res.status(404).json({ success: false, message: 'No active template found' });

    let dataConfig = tempStore.data_config as any || {};

    // Apply each update using dot notation (including nested and arrays)
    for (const [path, value] of Object.entries(updates)) {
      const parts = path.split('.');
      let target = dataConfig;
      for (let i = 0; i < parts.length - 1; i++) {
        const key = parts[i];
        // If the key contains an array index like "items[0]", we need to handle it
        if (key.includes('[')) {
          const match = key.match(/^(.+)\[(\d+)\]$/);
          if (match) {
            const arrName = match[1];
            const idx = parseInt(match[2], 10);
            if (!target[arrName]) target[arrName] = [];
            if (!target[arrName][idx]) target[arrName][idx] = {};
            target = target[arrName][idx];
          } else {
            if (!target[key] || typeof target[key] !== 'object') target[key] = {};
            target = target[key];
          }
        } else {
          if (!target[key] || typeof target[key] !== 'object') target[key] = {};
          target = target[key];
        }
      }
      const lastKey = parts[parts.length - 1];
      // Handle array index in last key (should not happen, but just in case)
      if (lastKey.includes('[')) {
        const match = lastKey.match(/^(.+)\[(\d+)\]$/);
        if (match) {
          const arrName = match[1];
          const idx = parseInt(match[2], 10);
          if (!target[arrName]) target[arrName] = [];
          target[arrName][idx] = value;
        } else {
          target[lastKey] = value;
        }
      } else {
        target[lastKey] = value;
      }
    }

    await prisma.tempStore.update({
      where: { id: tempStore.id },
      data: { data_config: dataConfig },
    });

    return res.status(200).json({ success: true, message: 'Content updated' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
};


// In store.controller.ts
export const updateStoreSettings = async (req: AuthRequest, res: Response) => {
  try {
    const storeId = parseInt(req.params.id as string, 10);
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });
    if (isNaN(storeId)) return res.status(400).json({ success: false, message: 'Invalid store ID' });

    const { name, address, phone, ville, description, slogan, hero_image, cover_image, logo, opening_hours, social_links, latitude, longitude } = req.body;

    // 1. Verify ownership
    const adminStore = await prisma.adminStore.findFirst({ where: { user_id: userId } });
    if (!adminStore) return res.status(403).json({ success: false, message: 'Access denied' });
    const store = await prisma.store.findFirst({ where: { id: storeId, adminstore_id: adminStore.id } });
    if (!store) return res.status(404).json({ success: false, message: 'Store not found' });

    // 2. Update Store table (only direct fields)
    const updateData: any = {};
    if (name !== undefined) updateData.name = name;
    if (address !== undefined) updateData.address = address;
    if (phone !== undefined) updateData.phone = phone;
    if (ville !== undefined) updateData.ville = ville;
    if (description !== undefined) updateData.description = description;
    if (latitude !== undefined) updateData.latitude = parseFloat(latitude);
    if (longitude !== undefined) updateData.longitude = parseFloat(longitude);

    // Build content JSON
    const existingContent = (store.content as any) || {};
    const newContent = {
      ...existingContent,
      ...(slogan !== undefined && { slogan }),
      ...(hero_image !== undefined && { hero_image }),
      ...(cover_image !== undefined && { cover_image }),
      ...(logo !== undefined && { logo }),
      ...(opening_hours !== undefined && { opening_hours }),
      ...(social_links !== undefined && { social_links }),
    };
    updateData.content = newContent;

    await prisma.store.update({ where: { id: storeId }, data: updateData });

    // 3. Update tempstore data_config (if any of these fields are provided)
    const tempStore = await prisma.tempStore.findFirst({
      where: { store_id: storeId, is_active: true },
    });
    if (tempStore && (hero_image !== undefined || cover_image !== undefined || logo !== undefined || opening_hours !== undefined || social_links !== undefined)) {
      let dataConfig = (tempStore.data_config as any) || {};

      if (hero_image !== undefined) {
        dataConfig.hero = { ...(dataConfig.hero || {}), image: hero_image };
      }
      if (cover_image !== undefined) {
        dataConfig.editorial = { ...(dataConfig.editorial || {}), image: cover_image };
      }
      if (logo !== undefined) {
        dataConfig.store = { ...(dataConfig.store || {}), logo_url: logo };
      }
      if (opening_hours !== undefined) {
        dataConfig.opening_hours = opening_hours;
      }
      // Inside the tempstore update block
      if (social_links !== undefined) {
        dataConfig.social_links = social_links;
      }

      console.log('[updateStoreSettings] social_links received:', social_links);
      console.log('[updateStoreSettings] updating data_config with social_links');



      await prisma.tempStore.update({
        where: { id: tempStore.id },
        data: { data_config: dataConfig },
      });
    }

    return res.status(200).json({ success: true, message: 'Settings updated' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
};


console.log('✅ updateStoreSettings exported', typeof updateStoreSettings);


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

// ─── Store categories (CRUD using StoreCategory table) ─────────────────────

// ─── Store categories (CRUD using StoreCategory table) ─────────────────────

export const getStoreCategories = async (req: AuthRequest, res: Response) => {
  try {
    const storeId = parseInt(req.params.storeId as string, 10);
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ error: 'Unauthorized' });

    // Check if user is either an admin of the store OR an employee of the store
    const store = await prisma.store.findFirst({
      where: {
        id: storeId,
        OR: [
          { adminstore: { user_id: userId } },
          { employees: { some: { user_id: userId } } }
        ]
      },
    });
    if (!store) return res.status(404).json({ error: 'Store not found' });

    const categories = await prisma.storeCategory.findMany({
      where: { store_id: storeId },
      orderBy: { name: 'asc' },
    });
    return res.json(categories);
  } catch (error) {
    console.error('ERROR in getStoreCategories:', error);
    const errMsg = error instanceof Error ? error.message : 'Internal server error';
    return res.status(500).json({ error: errMsg });
  }
};

export const createStoreCategory = async (req: AuthRequest, res: Response) => {
  try {
    const storeId = parseInt(req.params.storeId   as string, 10);
    const userId = req.user?.id;
    console.log('DEBUG createStoreCategory: received storeId:', storeId);
    console.log('DEBUG createStoreCategory: userId from req.user:', userId);
    
    if (!userId) return res.status(401).json({ error: 'Unauthorized' });

    const { name, description } = req.body;
    if (!name) return res.status(400).json({ error: 'Name is required' });

    // First, let's just get the store without any filters to confirm it exists
    const storeExists = await prisma.store.findUnique({ where: { id: storeId } });
    console.log('DEBUG createStoreCategory: storeExists:', storeExists);

    // Check if user is either an admin of the store OR an employee of the store
    const store = await prisma.store.findFirst({
      where: {
        id: storeId,
        OR: [
          { adminstore: { user_id: userId } },
          { employees: { some: { user_id: userId } } }
        ]
      },
      include: { adminstore: true, employees: true } // Include to debug
    });
    console.log('DEBUG createStoreCategory: store query result:', store);
    
    if (!store) return res.status(404).json({ error: 'Store not found' });

    const newCategory = await prisma.storeCategory.create({
      data: {
        name,
        description: description || '',
        store_id: storeId,
      },
    });
    return res.status(201).json(newCategory);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

export const updateStoreCategory = async (req: AuthRequest, res: Response) => {
  try {
    const storeId = parseInt(req.params.storeId as string, 10);
    const categoryId = parseInt(req.params.categoryId as string, 10);
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ error: 'Unauthorized' });

    const { name, description } = req.body;
    if (!name) return res.status(400).json({ error: 'Name is required' });

    // Check if user is either an admin of the store OR an employee of the store
    const store = await prisma.store.findFirst({
      where: {
        id: storeId,
        OR: [
          { adminstore: { user_id: userId } },
          { employees: { some: { user_id: userId } } }
        ]
      },
    });
    if (!store) return res.status(404).json({ error: 'Store not found' });

    const existing = await prisma.storeCategory.findFirst({
      where: { id: categoryId, store_id: storeId },
    });
    if (!existing) return res.status(404).json({ error: 'Category not found' });

    const updated = await prisma.storeCategory.update({
      where: { id: categoryId },
      data: { name, description },
    });
    return res.json(updated);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

export const deleteStoreCategory = async (req: AuthRequest, res: Response) => {
  try {
    const storeId = parseInt(req.params.storeId   as string, 10);
    const categoryId = parseInt(req.params.categoryId as string, 10);
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ error: 'Unauthorized' });

    // Check if user is either an admin of the store OR an employee of the store
    const store = await prisma.store.findFirst({
      where: {
        id: storeId,
        OR: [
          { adminstore: { user_id: userId } },
          { employees: { some: { user_id: userId } } }
        ]
      },
    });
    if (!store) return res.status(404).json({ error: 'Store not found' });

    const existing = await prisma.storeCategory.findFirst({
      where: { id: categoryId, store_id: storeId },
    });
    if (!existing) return res.status(404).json({ error: 'Category not found' });

    await prisma.storeCategory.delete({ where: { id: categoryId } });
    return res.status(204).send();
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Internal server error' });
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
