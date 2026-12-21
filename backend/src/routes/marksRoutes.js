import { Router } from 'express';
import {
  enterBulkMarks,
  getMarks,
  getPerformanceAnalytics,
  getStudentPerformanceReport,
  getStudentPerformanceReportPdf,
  deleteMarks,
} from '../controllers/marksController.js';
import { protect, authorize } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { bulkMarksSchema } from '../validators/operationsValidator.js';

const router = Router();

router.use(protect);

router.get('/', getMarks);
router.get('/analytics', getPerformanceAnalytics);
router.get('/report/:studentId', getStudentPerformanceReport);
router.get('/report/:studentId/pdf', getStudentPerformanceReportPdf);
router.post('/bulk', authorize('ADMIN', 'FACULTY'), validate(bulkMarksSchema), enterBulkMarks);
router.delete('/:id', authorize('ADMIN'), deleteMarks);

export default router;
