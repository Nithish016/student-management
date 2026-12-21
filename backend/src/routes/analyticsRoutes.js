import { Router } from 'express';
import {
  getAdminDashboard,
  getFacultyDashboard,
  getStudentDashboard,
  getReports,
} from '../controllers/analyticsController.js';
import { protect, authorize } from '../middleware/authMiddleware.js';

const router = Router();

router.use(protect);

router.get('/admin-dashboard', authorize('ADMIN'), getAdminDashboard);
router.get('/faculty-dashboard', authorize('FACULTY'), getFacultyDashboard);
router.get('/student-dashboard', authorize('STUDENT'), getStudentDashboard);
router.get('/reports', authorize('ADMIN', 'FACULTY'), getReports);

export default router;
