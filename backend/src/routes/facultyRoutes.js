import { Router } from 'express';
import {
  getFacultyList,
  getFacultyById,
  createFaculty,
  updateFaculty,
  toggleFacultyStatus,
  deleteFaculty,
} from '../controllers/facultyController.js';
import { protect, authorize } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { createFacultySchema, updateFacultySchema } from '../validators/facultyValidator.js';

const router = Router();

router.use(protect);

router.get('/', authorize('ADMIN', 'FACULTY', 'STUDENT'), getFacultyList);
router.get('/:id', authorize('ADMIN', 'FACULTY', 'STUDENT'), getFacultyById);
router.post('/', authorize('ADMIN'), validate(createFacultySchema), createFaculty);
router.put('/:id', authorize('ADMIN'), validate(updateFacultySchema), updateFaculty);
router.patch('/:id/status', authorize('ADMIN'), toggleFacultyStatus);
router.delete('/:id', authorize('ADMIN'), deleteFaculty);

export default router;
