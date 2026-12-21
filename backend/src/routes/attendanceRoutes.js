import { Router } from 'express';
import {
  markBulkAttendance,
  getAttendance,
  getAttendanceSummary,
  getClassAttendanceReport,
  getClassAttendanceReportPdf,
  updateAttendanceRecord,
  deleteAttendance,
} from '../controllers/attendanceController.js';
import { protect, authorize } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { bulkAttendanceSchema, updateAttendanceSchema } from '../validators/operationsValidator.js';

const router = Router();

router.use(protect);

router.get('/', getAttendance);
router.get('/summary', getAttendanceSummary);
router.get('/report', authorize('ADMIN', 'FACULTY'), getClassAttendanceReport);
router.get('/report/pdf', authorize('ADMIN', 'FACULTY'), getClassAttendanceReportPdf);
router.post('/bulk', authorize('ADMIN', 'FACULTY'), validate(bulkAttendanceSchema), markBulkAttendance);
router.put('/:id', authorize('ADMIN', 'FACULTY'), validate(updateAttendanceSchema), updateAttendanceRecord);
router.delete('/:id', authorize('ADMIN', 'FACULTY'), deleteAttendance);

export default router;
