import mongoose from 'mongoose';

export const NOTIFICATION_CATEGORIES = [
  'ASSIGNMENT',
  'TIMETABLE',
  'ATTENDANCE',
  'EXAMINATION',
  'RESULT',
  'FEE',
  'GENERAL',
];

const notificationSchema = new mongoose.Schema(
  {
    recipientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Notification title is required'],
      trim: true,
    },
    message: {
      type: String,
      required: [true, 'Notification message is required'],
      trim: true,
    },
    category: {
      type: String,
      enum: NOTIFICATION_CATEGORIES,
      default: 'GENERAL',
      index: true,
    },
    type: {
      type: String,
      enum: ['INFO', 'SUCCESS', 'WARNING', 'ALERT'],
      default: 'INFO',
    },
    targetRole: {
      type: String,
      enum: ['ALL', 'ADMIN', 'FACULTY', 'STUDENT', 'SPECIFIC', 'DEPARTMENT', 'CLASS'],
      default: 'ALL',
      index: true,
    },
    targetDepartment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      default: null,
      index: true,
    },
    targetCourse: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Course',
      default: null,
      index: true,
    },
    targetSemester: {
      type: Number,
      default: null,
    },
    targetSection: {
      type: String,
      uppercase: true,
      trim: true,
      default: null,
    },
    recipients: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    isRead: {
      type: Boolean,
      default: false,
      index: true,
    },
    readBy: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    link: {
      type: String,
      trim: true,
      default: '',
    },
    sendEmail: {
      type: Boolean,
      default: false,
    },
    emailStatus: {
      type: String,
      enum: ['NOT_REQUESTED', 'QUEUED', 'SENT', 'SKIPPED', 'FAILED'],
      default: 'NOT_REQUESTED',
    },
    emailSentCount: {
      type: Number,
      default: 0,
    },
    emailError: {
      type: String,
      default: '',
    },
  },
  { timestamps: true }
);

notificationSchema.index({ targetRole: 1, category: 1, createdAt: -1 });
notificationSchema.index({ targetDepartment: 1, createdAt: -1 });
notificationSchema.index({ targetCourse: 1, targetSemester: 1, createdAt: -1 });

export const Notification = mongoose.model('Notification', notificationSchema);
