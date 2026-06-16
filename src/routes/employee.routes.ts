import { Router } from 'express';
import { auth } from '../middleware/auth.middleware';
import { requireEmployee } from '../middleware/employee.middleware';
import {
  getEmployeeMe,
  getEmployeeDashboard,
  getEmployeeProducts,
  getEmployeeProductById,
} from '../controllers/employee.controller';

const router = Router();

// All employee routes require JWT + store_employee user_type
router.use(auth, requireEmployee);

router.get('/me',              getEmployeeMe);
router.get('/dashboard',       getEmployeeDashboard);
router.get('/products',        getEmployeeProducts);
router.get('/products/:id',    getEmployeeProductById);

export default router;
