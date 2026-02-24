import { Router } from 'express';
import { createStore } from '../controllers/store.controller.js';


const router = Router();

router.post("/createStore", createStore);



export default router;