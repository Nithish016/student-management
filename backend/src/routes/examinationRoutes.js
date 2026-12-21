import { Router } from 'express';
import {
  getExaminations,
  createExamination,
  updateExamination,
  deleteExamination,
  getGradingRules,
  updateGradingRules,
} from '../controllers/examinationController.js';
import { protect, authorize } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { examinationSchema, gradingRulesSchema } from '../validators/operationsValidator.js';

const router = Router();

router.use(protect);

router.get('/grading-rules', getGradingRules);
router.put('/grading-rules', authorize('ADMIN'), validate(gradingRulesSchema), updateGradingRules);

router.get('/', getExaminations);
router.post('/', authorize('ADMIN'), validate(examinationSchema), createExamination);
router.put('/:id', authorize('ADMIN', 'FACULTY'), validate(examinationSchema.partial()), updateExamination);
router.delete('/:id', authorize('ADMIN'), deleteExamination);

export default router;
