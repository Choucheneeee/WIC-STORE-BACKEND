import { Response } from "express";
import { PrismaClient } from "@prisma/client";
import { AuthRequest } from "../middleware/auth.middleware";

const prisma = new PrismaClient();

export const createStore = async (req: AuthRequest, res: Response) => {
  try {
    const { name, address, ville, description, latitude, longitude, phone } = req.body;
    if (!name || !address || !ville || !description) {
      return res.status(400).json({
        message: "Name, address, ville, and description are required",
      });
    }
    console.log("User ID from JWT:", req); // Debug: Check user ID from JWT
    // 🔐 user jey men JWT middleware
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({
        message: "Unauthorized",
      });
    }

    // Nlawjou adminStore mta3 user
    const existAdminStore = await prisma.adminStore.findFirst({
      where: { user_id: userId },
    });

    if (!existAdminStore) {
      return res.status(400).json({
        message: "Admin store not found for this user",
      });
    }

    const categorie_id = 1;

    const existCategorie = await prisma.categorie.findFirst({
      where: { id: categorie_id },
    });

    if (!existCategorie) {
      return res.status(400).json({
        message: "Category not found",
      });
    }

    const store = await prisma.store.create({
      data: {
        name,
        address,
        ville,
        description,
        adminstore: { connect: { id: existAdminStore.id } },
        categorie: { connect: { id: categorie_id } },
        latitude,
        longitude,
        phone,
       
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
