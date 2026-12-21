import express from 'express';
import {
  getAssignments,
  getAssignmentById,
  createAssignment,
  updateAssignment,
  deleteAssignment,
  downloadAssignmentAttachment,
  submitAssignment,
  getAssignmentSubmissions,
  downloadSubmissionFile,
  gradeSubmission,
} from '../controllers/assignmentController.js';
import { protect, authorize } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { upload } from '../middleware/uploadMiddleware.js';
import {
  createAssignmentSchema,
  updateAssignmentSchema,
  gradeSubmissionSchema,
} from '../validators/operationsValidator.js';

const router = express.Router();

router.use(protect);

// Specific sub-routes before :id routes
router.get('/submissions/:submissionId/download', downloadSubmissionFile);
router.put(
  '/submissions/:submissionId/grade',
  authorize('FACULTY', 'ADMIN'),
  validate(gradeSubmissionSchema),
  gradeSubmission
);

router.get('/', getAssignments);
router.post(
  '/',
  authorize('FACULTY', 'ADMIN'),
  upload.single('attachment'),
  validate(createAssignmentSchema),
  createAssignment
);

router.get('/:id', getAssignmentById);
router.put(
  '/:id',
  authorize('FACULTY', 'ADMIN'),
  upload.single('attachment'),
  validate(updateAssignmentSchema),
  updateAssignment
);
router.delete('/:id', authorize('FACULTY', 'ADMIN'), deleteAssignment);
router.get('/:id/attachment', downloadAssignmentAttachment);

router.post('/:id/submit', authorize('STUDENT'), upload.single('file'), submitAssignment);
router.get('/:id/submissions', authorize('FACULTY', 'ADMIN'), getAssignmentSubmissions);

export default router;
