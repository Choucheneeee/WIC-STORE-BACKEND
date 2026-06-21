import { Router } from 'express';
import { auth } from '../middleware/auth.middleware';
import { requireEmployee } from '../middleware/employee.middleware';
import { upload } from '../middleware/upload.middleware';
import {
  getEmployeeMe,
  getEmployeeStores,
  getEmployeeDashboard,
  getEmployeeProducts,
  getEmployeeProductById,
  createEmployeeProduct,
  softDeleteEmployeeProduct,
  getEmployeeTrash,
  restoreEmployeeProduct,
  getEmployeeProductStats,
  getEmployeeCategories,
  createEmployeeCategory,
  updateEmployeeCategory,
  deleteEmployeeCategory,
} from '../controllers/employee.controller';

const router = Router();

// All employee routes require JWT + store_employee user_type
router.use(auth, requireEmployee);

router.get('/me',                                  getEmployeeMe);
router.get('/stores',                              getEmployeeStores);
router.get('/dashboard',                           getEmployeeDashboard);
router.get('/products/trash',                      getEmployeeTrash);          // must be before /products/:id
router.get('/products/stats',                       getEmployeeProductStats);
router.get('/products',                            getEmployeeProducts);
router.get('/products/:id',                        getEmployeeProductById);
router.post('/products', upload.single('image'),   createEmployeeProduct);
router.delete('/products/:id',                     softDeleteEmployeeProduct);
router.patch('/products/:id/restore',              restoreEmployeeProduct);

// Employee store categories
router.get('/categories',                          getEmployeeCategories);
router.post('/categories',                         createEmployeeCategory);
router.put('/categories/:categoryId',              updateEmployeeCategory);
router.delete('/categories/:categoryId',           deleteEmployeeCategory);

export default router;
