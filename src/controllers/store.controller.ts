import { Request, Response } from 'express';

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();


export const createStore = async (req:Request, res:Response) => {

    try{
        
    const { name, address,adminstore_id,latitude,longitude,phone  } = req.body;


    console.log("req.bodyyyy",req.body);
    console.log("adminstore_id",adminstore_id)

    const categorie_id=1
    const existadminstore = await prisma.adminStore.findFirst({
      where: { id:adminstore_id }
    });
     if (!existadminstore) {
      return res.status(400).json({
        message: "Admin store non exist"
      });
    }

    const existcategorie = await prisma.categorie.findFirst({
      where: { id:categorie_id }
    });
     if (!existcategorie) {
      return res.status(400).json({
        message: "categorie  non exist"
      });
    }


  const store = await prisma.store.create({
    data: {
      name,
      address,
      adminstore: { connect: { id: adminstore_id } },
      categorie: { connect: { id: categorie_id } },
      latitude,
      longitude,
      phone
    },
  });




   res.status(201).json({
      message: "Store created successfully ✅",
      store: {
        id: store.id,
        name:store.name,
        is_active: store.is_active,
        phone: store.phone,
        address:store.address

      }
  })
}
  catch (error:any){
   res.status(500).json({
      message: "Server error",
      error: error.message
    });
}
    }


