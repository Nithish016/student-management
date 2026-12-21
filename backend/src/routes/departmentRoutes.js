import { Router } from 'express';
import {
  getDepartments,
  getDepartmentById,
  createDepartment,
  updateDepartment,
  deleteDepartment,
} from '../controllers/departmentController.js';
import { protect, authorize } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { departmentSchema } from '../validators/academicValidator.js';

const router = Router();

router.use(protect);

router.get('/', getDepartments);
router.get('/:id', getDepartmentById);
router.post('/', authorize('ADMIN'), validate(departmentSchema), createDepartment);
router.put('/:id', authorize('ADMIN'), validate(departmentSchema.partial()), updateDepartment);
router.delete('/:id', authorize('ADMIN'), deleteDepartment);

export default router;
