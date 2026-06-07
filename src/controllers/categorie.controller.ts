import { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// ✅ GET CATEGORIE
export const getCategorie = async (req: Request, res: Response) => {
    try {
        const categories = await prisma.categorie.findMany({
            select: {
                id: true,
                nom: true
            }
        });
        res.json(
            categories.map(c => ({
                id: c.id,
                name: c.nom
            }))
        );
    }
    catch (error) {
        console.error(error);
        res.status(500).json({ message: "Erreur serveur" });
    }
 
}; 