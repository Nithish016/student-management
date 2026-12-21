import { Router } from 'express';
import {
  getMyNotifications,
  createNotification,
  markAsRead,
  markAllAsRead,
  deleteNotification,
  getEmailStatus,
  sendTestEmailCheck,
} from '../controllers/notificationController.js';
import { protect, authorize } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { createNotificationSchema } from '../validators/operationsValidator.js';

const router = Router();

router.use(protect);

router.get('/', getMyNotifications);
router.get('/email-status', authorize('ADMIN'), getEmailStatus);
router.post('/test-email', authorize('ADMIN'), sendTestEmailCheck);
router.post('/', authorize('ADMIN', 'FACULTY'), validate(createNotificationSchema), createNotification);
router.patch('/read-all', markAllAsRead);
router.patch('/:id/read', markAsRead);
router.delete('/:id', authorize('ADMIN'), deleteNotification);

export default router;
