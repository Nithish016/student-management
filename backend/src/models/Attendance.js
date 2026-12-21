import mongoose from 'mongoose';

const auditLogSchema = new mongoose.Schema(
  {
    previousStatus: {
      type: String,
      enum: ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'],
      required: true,
    },
    newStatus: {
      type: String,
      enum: ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'],
      required: true,
    },
    previousRemarks: { type: String, default: '' },
    newRemarks: { type: String, default: '' },
    reason: { type: String, required: true, trim: true },
    correctedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    correctedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const attendanceSchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      alias: 'studentId',
      ref: 'Student',
      required: true,
      index: true,
    },
    subject: {
      type: mongoose.Schema.Types.ObjectId,
      alias: 'subjectId',
      ref: 'Subject',
      required: true,
      index: true,
    },
    course: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Course',
      required: true,
      index: true,
    },
    department: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      default: null,
      index: true,
    },
    semester: {
      type: Number,
      min: 1,
      max: 12,
      default: null,
      index: true,
    },
    section: {
      type: String,
      uppercase: true,
      trim: true,
      default: 'A',
    },
    faculty: {
      type: mongoose.Schema.Types.ObjectId,
      alias: 'facultyId',
      ref: 'Faculty',
      default: null,
    },
    date: {
      type: Date,
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'],
      required: true,
    },
    remarks: {
      type: String,
      trim: true,
      default: '',
    },
    markedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    auditLogs: {
      type: [auditLogSchema],
      default: [],
    },
  },
  { timestamps: true }
);

attendanceSchema.pre('validate', function (next) {
  if (this.date) {
    const d = new Date(this.date);
    this.date = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  }
  next();
});

// Prevent duplicate attendance records for the same student, subject, and date
attendanceSchema.index({ student: 1, subject: 1, date: 1 }, { unique: true });
attendanceSchema.index({ subject: 1, date: -1 });
attendanceSchema.index({ course: 1, semester: 1, section: 1, date: -1 });

export const Attendance = mongoose.model('Attendance', attendanceSchema);
