import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// GET /api/categories
export const getCategorie = async (req: Request, res: Response) => {
    try {
        const categories = await prisma.categorie.findMany({
            select: {
                id: true,
                nom: true,
            },
            orderBy: { nom: 'asc' },
        });
        // Return nom directly — matches the frontend interface { id, nom }
        res.json(categories);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Erreur serveur' });
    }
};