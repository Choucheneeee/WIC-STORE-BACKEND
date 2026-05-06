import { Request,Response } from "express";
import { PrismaClient } from "@prisma/client";
import { AuthRequest } from "../middleware/auth.middleware";

const prisma = new PrismaClient();

export const getTempStoreByStoreId = async (req: AuthRequest, res: Response) => {
  try {
    const storeId = Number(req.params.storeId);
    const userId = req.user?.id;

    if (!userId) return res.status(401).json({ error: 'Unauthorized' });
    if (!storeId) return res.status(400).json({ error: 'Missing store ID' });

    // Optional: verify user owns the store
    const adminstore = await prisma.adminStore.findFirst({ where: { user_id: userId } });
    if (!adminstore) return res.status(403).json({ error: 'Access denied' });

    // Find the active TempStore for this store
    const tempStore = await prisma.tempStore.findFirst({
      where: { store_id: storeId, is_active: true },
      include: { template: true }, // include base template info if needed
    });

    if (!tempStore) return res.status(404).json({ error: 'No active template found for this store' });

    // Return the full tempStore object (contains json_config, data_config, color_config)
    res.status(200).json(tempStore);
  } catch (error) {
    console.error('Error fetching tempstore:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const getTemplates = async (req: Request, res: Response) => {
  try {
    const templates = await prisma.template.findMany({
      where: { is_active: true }, // ne montrer que les templates actifs
      include: { category: true }, // inclure les infos de la catégorie
      orderBy: { created_at: 'desc' },
    });
    res.json(templates);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Erreur serveur" });
  }
};

export const getTemplateById = async (req: Request, res: Response) => {
  const { id } = req.params;

  if (!id || Array.isArray(id)) {
    return res.status(400).json({ message: "ID invalide" });
  }
  try {
    const template = await prisma.template.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        display_name: true,
        description: true,
        category_id: true,
        template_key: true,
        price: true,
        is_premium: true,
        is_featured: true,
        is_active: true,
        preview_image: true,
        thumbnail: true,
        json_config: true,
        demo_data: true,
        design: true,           // <-- force inclusion
        version: true,
        author: true,
        tags: true,
        features: true,
        usage_count: true,
        created_at: true,
        updated_at: true,
      }
    });

    console.log("Template trouvé :", template);

    if (!template) {
      return res.status(404).json({ message: "Template non trouvé" });
    }
    res.json(template);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Erreur serveur" });
  }
};


export const createtemplate = async (req: AuthRequest, res: Response) => {
  try {


    // Extraire les données du corps de la requête
    const {
      name,
      display_name,
      description,
      category_id,
      template_key,
      price,
      is_premium,
      is_featured,
      is_active,
      preview_image,
      thumbnail,
      json_config,
      version,
      author,
      tags,
      features,
    } = req.body;

    // Validation des champs obligatoires
    if (!name || !display_name || !category_id || !template_key || !json_config) {
      return res.status(400).json({
        message: "Champs obligatoires manquants : name, display_name, category_id, template_key, json_config",
      });
    }

    // Vérifier que la catégorie existe
    const category = await prisma.categorie.findUnique({
      where: { id: Number(category_id) }, // Conversion en number si nécessaire
    });
    if (!category) {
      return res.status(404).json({ message: "Catégorie introuvable" });
    }

    // Vérifier l'unicité du couple (category_id, template_key)
    const existingTemplate = await prisma.template.findUnique({
      where: {
        category_id_template_key: {
          category_id: Number(category_id),
          template_key,
        },
      },
    });
    if (existingTemplate) {
      return res.status(409).json({
        message: "Un template avec cette clé existe déjà dans cette catégorie",
      });
    }

    // Créer le template
    const template = await prisma.template.create({
      data: {
        name,
        display_name,
        description,
        category_id: Number(category_id),
        template_key,
        price: price !== undefined ? price : 0.0,
        is_premium: is_premium ?? false,
        is_featured: is_featured ?? false,
        is_active: is_active ?? true,
        preview_image,
        thumbnail,
        json_config, // Prisma accepte directement un objet JavaScript
        version: version || "1.0.0",
        author: author || "WIC-STORE",
        tags: tags || [],
        features: features || [],
        usage_count: 0,
      },
    });

    res.status(201).json({
      message: "Template créé avec succès",
      template,
    });
  } catch (error) {
    console.error("Erreur lors de la création du template :", error);
    res.status(500).json({ message: "Erreur interne du serveur" });
  }
};