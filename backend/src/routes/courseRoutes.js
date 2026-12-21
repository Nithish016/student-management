import { Router } from 'express';
import {
  getCourses,
  createCourse,
  updateCourse,
  deleteCourse,
} from '../controllers/courseController.js';
import { protect, authorize } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { courseSchema } from '../validators/academicValidator.js';

const router = Router();

router.use(protect);

router.get('/', getCourses);
router.post('/', authorize('ADMIN'), validate(courseSchema), createCourse);
router.put('/:id', authorize('ADMIN'), validate(courseSchema.partial()), updateCourse);
router.delete('/:id', authorize('ADMIN'), deleteCourse);

export default router;
