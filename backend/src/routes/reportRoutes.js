import { Router } from 'express';
import {
  downloadAdminStudentsPdf,
  downloadAdminFacultyPdf,
  downloadAdminDepartmentsPdf,
  downloadAdminAttendancePdf,
  downloadAdminFeeCollectionPdf,
  downloadAdminEnrollmentPdf,
  downloadFacultyAttendancePdf,
  downloadFacultyPerformancePdf,
  downloadFacultyAssignmentGradingPdf,
  downloadStudentAcademicPdf,
  downloadStudentAttendancePdf,
  downloadStudentMarksheetPdf,
  downloadStudentFeeStatementPdf,
} from '../controllers/reportController.js';
import { protect, authorize } from '../middleware/authMiddleware.js';

const router = Router();

router.use(protect);

// Admin institutional reports
router.get('/admin/students/pdf', authorize('ADMIN'), downloadAdminStudentsPdf);
router.get('/admin/faculty/pdf', authorize('ADMIN'), downloadAdminFacultyPdf);
router.get('/admin/departments/pdf', authorize('ADMIN'), downloadAdminDepartmentsPdf);
router.get('/admin/attendance/pdf', authorize('ADMIN'), downloadAdminAttendancePdf);
router.get('/admin/fees/pdf', authorize('ADMIN'), downloadAdminFeeCollectionPdf);
router.get('/admin/enrollment/pdf', authorize('ADMIN'), downloadAdminEnrollmentPdf);

// Faculty authorized class/subject reports
router.get('/faculty/attendance/pdf', authorize('FACULTY', 'ADMIN'), downloadFacultyAttendancePdf);
router.get('/faculty/performance/pdf', authorize('FACULTY', 'ADMIN'), downloadFacultyPerformancePdf);
router.get('/faculty/assignments/pdf', authorize('FACULTY', 'ADMIN'), downloadFacultyAssignmentGradingPdf);

// Student personal self-only reports
router.get('/student/academic/pdf', authorize('STUDENT'), downloadStudentAcademicPdf);
router.get('/student/attendance/pdf', authorize('STUDENT'), downloadStudentAttendancePdf);
router.get('/student/marksheet/pdf', authorize('STUDENT'), downloadStudentMarksheetPdf);
router.get('/student/fees/pdf', authorize('STUDENT'), downloadStudentFeeStatementPdf);

export default router;
