import { Router } from 'express';
import { createStore } from '../controllers/store.controller';
import { Authprotect } from "../middleware/auth.middleware";


const router = Router();

router.post("/createStore", createStore);



export default router;