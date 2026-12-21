import { Notification } from '../models/Notification.js';
import { User } from '../models/User.js';
import { Student } from '../models/Student.js';
import { Faculty } from '../models/Faculty.js';
import { buildEduManageEmailTemplate } from './emailTemplates.js';
import { sendTemplatedEmail, queueAsyncTask } from './emailService.js';

export const resolveNotificationRecipientEmails = async ({
  targetRole = 'ALL',
  targetDepartment = null,
  targetCourse = null,
  targetSemester = null,
  targetSection = null,
  recipients = [],
}) => {
  if (targetRole === 'SPECIFIC' && recipients.length > 0) {
    const users = await User.find({ _id: { $in: recipients }, isActive: true }).select('email');
    return users.map((u) => u.email).filter(Boolean);
  }

  if (targetRole === 'DEPARTMENT' && targetDepartment) {
    const [students, faculty] = await Promise.all([
      Student.find({ department: targetDepartment, status: 'ACTIVE' }).populate('user', 'email isActive'),
      Faculty.find({ department: targetDepartment, status: 'ACTIVE' }).populate('user', 'email isActive'),
    ]);
    return [
      ...students.filter((s) => s.user?.isActive).map((s) => s.user.email),
      ...faculty.filter((f) => f.user?.isActive).map((f) => f.user.email),
    ].filter(Boolean);
  }

  if (targetRole === 'CLASS' && targetCourse) {
    const stuFilter = { course: targetCourse, status: 'ACTIVE' };
    if (targetSemester) stuFilter.semester = Number(targetSemester);
    if (targetSection) stuFilter.section = String(targetSection).toUpperCase();
    const students = await Student.find(stuFilter).populate('user', 'email isActive');
    return students.filter((s) => s.user?.isActive).map((s) => s.user.email).filter(Boolean);
  }

  if (['ADMIN', 'FACULTY', 'STUDENT'].includes(targetRole)) {
    const users = await User.find({ role: targetRole, isActive: true }).select('email');
    return users.map((u) => u.email).filter(Boolean);
  }

  if (targetRole === 'ALL') {
    const users = await User.find({ isActive: true }).select('email');
    return users.map((u) => u.email).filter(Boolean);
  }

  return [];
};

export const dispatchNotificationEmailAsync = ({
  notificationDoc,
  details = [],
  senderName = 'EduManage System',
  explicitEmails = null,
}) => {
  queueAsyncTask(async () => {
    try {
      const targetEmails =
        Array.isArray(explicitEmails) && explicitEmails.length > 0
          ? explicitEmails
          : await resolveNotificationRecipientEmails(notificationDoc);

      const rendered = buildEduManageEmailTemplate({
        category: notificationDoc.category || 'GENERAL',
        title: notificationDoc.title,
        message: notificationDoc.message,
        details,
        actionUrl: notificationDoc.link || '',
        senderName,
      });

      const dedupeKey = `${notificationDoc.category}:${notificationDoc.title}:${notificationDoc.targetRole}:${notificationDoc.targetCourse || ''}:${notificationDoc.targetSemester || ''}`;
      const result = await sendTemplatedEmail({
        recipients: targetEmails,
        ...rendered,
        dedupeKey,
      });

      await Notification.findByIdAndUpdate(notificationDoc._id, {
        emailStatus: result.status,
        emailSentCount: result.sentCount || 0,
        emailError: result.error || '',
      }).catch(() => {});
    } catch (err) {
      console.error('Failed dispatching background notification email:', err.message);
      await Notification.findByIdAndUpdate(notificationDoc._id, {
        emailStatus: 'FAILED',
        emailError: err.message,
      }).catch(() => {});
    }
  });
};

export const createSystemNotification = async ({
  title,
  message,
  category = 'GENERAL',
  type = 'INFO',
  targetRole = 'ALL',
  targetDepartment = null,
  targetCourse = null,
  targetSemester = null,
  targetSection = null,
  recipients = [],
  createdBy = null,
  link = '',
  sendEmail = false,
  emailDetails = [],
  senderName = 'EduManage System',
  explicitEmails = null,
}) => {
  try {
    const doc = await Notification.create({
      title,
      message,
      category,
      type,
      targetRole,
      targetDepartment,
      targetCourse,
      targetSemester,
      targetSection,
      recipients,
      createdBy,
      link,
      sendEmail: Boolean(sendEmail),
      emailStatus: sendEmail ? 'QUEUED' : 'NOT_REQUESTED',
    });

    if (sendEmail) {
      dispatchNotificationEmailAsync({
        notificationDoc: doc,
        details: emailDetails,
        senderName,
        explicitEmails,
      });
    }

    return doc;
  } catch (err) {
    console.error('Failed to create system notification:', err.message);
    return null;
  }
};
