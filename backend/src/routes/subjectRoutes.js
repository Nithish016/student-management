import { Router } from 'express';
import {
  getSubjects,
  createSubject,
  updateSubject,
  deleteSubject,
} from '../controllers/subjectController.js';
import { protect, authorize } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { subjectSchema } from '../validators/academicValidator.js';

const router = Router();

router.use(protect);

router.get('/', getSubjects);
router.post('/', authorize('ADMIN'), validate(subjectSchema), createSubject);
router.put('/:id', authorize('ADMIN'), validate(subjectSchema.partial()), updateSubject);
router.delete('/:id', authorize('ADMIN'), deleteSubject);

export default router;
