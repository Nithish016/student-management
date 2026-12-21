import express from 'express';
import {
  getTimetable,
  getTodayTimetable,
  createTimetableEntry,
  updateTimetableEntry,
  deleteTimetableEntry,
} from '../controllers/timetableController.js';
import { protect, authorize } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { timetableSchema, updateTimetableSchema } from '../validators/operationsValidator.js';

const router = express.Router();

router.use(protect);

router.get('/', getTimetable);
router.get('/today', getTodayTimetable);
router.post('/', authorize('ADMIN'), validate(timetableSchema), createTimetableEntry);
router.put('/:id', authorize('ADMIN'), validate(updateTimetableSchema), updateTimetableEntry);
router.delete('/:id', authorize('ADMIN'), deleteTimetableEntry);

export default router;
