import { Notification } from '../models/Notification.js';
import { Student } from '../models/Student.js';
import { Faculty } from '../models/Faculty.js';
import { Course } from '../models/Course.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendResponse } from '../utils/ApiResponse.js';
import { ApiError } from '../utils/ApiError.js';
import { getPagination, buildPaginationMeta } from '../utils/pagination.js';
import { dispatchNotificationEmailAsync } from '../services/notificationService.js';
import { sendDevelopmentTestEmail, isSmtpConfigured } from '../services/emailService.js';
import { env } from '../config/env.js';

const buildUserNotificationFilter = async (reqUser) => {
  if (reqUser.role === 'ADMIN') {
    return {
      $or: [
        { targetRole: { $in: ['ALL', 'ADMIN'] } },
        { recipients: reqUser._id },
        { createdBy: reqUser._id },
      ],
    };
  }

  if (reqUser.role === 'FACULTY') {
    const faculty = await Faculty.findOne({ user: reqUser._id }).select('department');
    const orClauses = [
      { targetRole: 'ALL' },
      { targetRole: 'FACULTY' },
      { recipients: reqUser._id },
      { createdBy: reqUser._id },
    ];
    if (faculty?.department) {
      orClauses.push({ targetRole: 'DEPARTMENT', targetDepartment: faculty.department });
    }
    return { $or: orClauses };
  }

  // STUDENT
  const student = await Student.findOne({ user: reqUser._id }).select('department course semester section');
  const orClauses = [
    { targetRole: 'ALL' },
    { targetRole: 'STUDENT' },
    { recipients: reqUser._id },
  ];

  if (student?.department) {
    orClauses.push({ targetRole: 'DEPARTMENT', targetDepartment: student.department });
  }
  if (student?.course) {
    orClauses.push({
      targetRole: 'CLASS',
      targetCourse: student.course,
      $and: [
        { $or: [{ targetSemester: null }, { targetSemester: student.semester }] },
        { $or: [{ targetSection: null }, { targetSection: '' }, { targetSection: student.section || 'A' }] },
      ],
    });
  }

  return { $or: orClauses };
};

export const getMyNotifications = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const { category, readStatus } = req.query;

  const baseFilter = await buildUserNotificationFilter(req.user);
  const queryFilter = { ...baseFilter };
  if (category && category !== 'ALL') {
    queryFilter.category = category;
  }
  if (readStatus === 'unread') {
    queryFilter.readBy = { $ne: req.user._id };
  } else if (readStatus === 'read') {
    queryFilter.readBy = req.user._id;
  }

  const [notifications, total, unreadCount] = await Promise.all([
    Notification.find(queryFilter)
      .populate('createdBy', 'name role')
      .populate('targetDepartment', 'name code')
      .populate('targetCourse', 'name code')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Notification.countDocuments(queryFilter),
    Notification.countDocuments({
      ...baseFilter,
      readBy: { $ne: req.user._id },
    }),
  ]);

  const formatted = notifications.map((n) => ({
    ...n.toObject(),
    isRead: n.readBy.some((id) => String(id) === String(req.user._id)),
  }));

  sendResponse(res, 200, 'Notifications fetched', formatted, {
    ...buildPaginationMeta(total, page, limit),
    unreadCount,
  });
});

export const createNotification = asyncHandler(async (req, res) => {
  const payload = { ...req.body };

  if (req.user.role === 'FACULTY') {
    if (['ALL', 'ADMIN', 'FACULTY', 'DEPARTMENT'].includes(payload.targetRole)) {
      throw new ApiError(403, 'Faculty can only notify assigned classes or students');
    }
    if (payload.targetRole === 'CLASS' && !payload.targetCourse) {
      throw new ApiError(400, 'Please select a course/class to notify');
    }
  }

  if (payload.targetRole === 'DEPARTMENT' && !payload.targetDepartment) {
    throw new ApiError(400, 'Target department is required');
  }
  if (payload.targetRole === 'CLASS') {
    if (!payload.targetCourse) throw new ApiError(400, 'Target course/class is required');
    const courseExists = await Course.findById(payload.targetCourse).select('name code');
    if (!courseExists) throw new ApiError(404, 'Target course not found');
  }

  const shouldEmail = Boolean(payload.sendEmail);

  const notification = await Notification.create({
    ...payload,
    createdBy: req.user._id,
    sendEmail: shouldEmail,
    emailStatus: shouldEmail ? 'QUEUED' : 'NOT_REQUESTED',
  });

  if (shouldEmail) {
    dispatchNotificationEmailAsync({
      notificationDoc: notification,
      senderName: req.user.name,
    });
  }

  const populated = await Notification.findById(notification._id)
    .populate('createdBy', 'name role')
    .populate('targetDepartment', 'name code')
    .populate('targetCourse', 'name code');

  sendResponse(res, 201, 'Notification sent successfully', populated);
});

export const markAsRead = asyncHandler(async (req, res) => {
  const notification = await Notification.findByIdAndUpdate(
    req.params.id,
    { $addToSet: { readBy: req.user._id } },
    { new: true }
  );
  if (!notification) throw new ApiError(404, 'Notification not found');
  sendResponse(res, 200, 'Notification marked as read', notification);
});

export const markAllAsRead = asyncHandler(async (req, res) => {
  const baseFilter = await buildUserNotificationFilter(req.user);
  await Notification.updateMany(
    { ...baseFilter, readBy: { $ne: req.user._id } },
    { $addToSet: { readBy: req.user._id } }
  );
  sendResponse(res, 200, 'All notifications marked as read');
});

export const deleteNotification = asyncHandler(async (req, res) => {
  const notification = await Notification.findByIdAndDelete(req.params.id);
  if (!notification) throw new ApiError(404, 'Notification not found');
  sendResponse(res, 200, 'Notification deleted');
});

export const getEmailStatus = asyncHandler(async (_req, res) => {
  sendResponse(res, 200, 'Email configuration status fetched', {
    smtpConfigured: isSmtpConfigured(),
    emailEnabled: env.smtp.enabled,
    useEthereal: env.smtp.useEthereal,
    smtpHost: isSmtpConfigured() ? env.smtp.host : 'Not configured (Ethereal test sandbox available in dev)',
    smtpFrom: env.smtp.from,
  });
});

export const sendTestEmailCheck = asyncHandler(async (req, res) => {
  const targetEmail = (req.body?.to || req.user.email || '').trim();
  if (!targetEmail || !targetEmail.includes('@')) {
    throw new ApiError(400, 'Valid destination email address is required');
  }
  const result = await sendDevelopmentTestEmail({
    to: targetEmail,
    requestedBy: req.user.name,
  });
  sendResponse(res, 200, `Test email status: ${result.status}`, result);
});
