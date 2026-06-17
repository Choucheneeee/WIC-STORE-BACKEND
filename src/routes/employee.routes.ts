import { Router } from 'express';
import { auth } from '../middleware/auth.middleware';
import { requireEmployee } from '../middleware/employee.middleware';
import { upload } from '../middleware/upload.middleware';
import {
  getEmployeeMe,
  getEmployeeDashboard,
  getEmployeeProducts,
  getEmployeeProductById,
  createEmployeeProduct,
} from '../controllers/employee.controller';

const router = Router();

// All employee routes require JWT + store_employee user_type
router.use(auth, requireEmployee);

router.get('/me',                                  getEmployeeMe);
router.get('/dashboard',                           getEmployeeDashboard);
router.get('/products',                            getEmployeeProducts);
router.get('/products/:id',                        getEmployeeProductById);
// POST — auth + requireEmployee already applied above; multer processes the file
router.post('/products', upload.single('image'),   createEmployeeProduct);

export default router;
