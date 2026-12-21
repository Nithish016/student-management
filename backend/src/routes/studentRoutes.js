import { Router } from 'express';
import {
  getStudents,
  getStudentById,
  createStudent,
  updateStudent,
  toggleStudentStatus,
  deleteStudent,
} from '../controllers/studentController.js';
import { protect, authorize } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { createStudentSchema, updateStudentSchema } from '../validators/studentValidator.js';

const router = Router();

router.use(protect);

router.get('/', authorize('ADMIN', 'FACULTY'), getStudents);
router.get('/:id', authorize('ADMIN', 'FACULTY', 'STUDENT'), getStudentById);
router.post('/', authorize('ADMIN'), validate(createStudentSchema), createStudent);
router.put('/:id', authorize('ADMIN'), validate(updateStudentSchema), updateStudent);
router.patch('/:id/status', authorize('ADMIN'), toggleStudentStatus);
router.delete('/:id', authorize('ADMIN'), deleteStudent);

export default router;
