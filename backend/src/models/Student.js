import mongoose from 'mongoose';

const studentSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      alias: 'userId',
      ref: 'User',
      required: true,
      unique: true,
    },
    studentId: {
      type: String,
      required: [true, 'Student ID is required'],
      unique: true,
      uppercase: true,
      trim: true,
    },
    rollNumber: {
      type: String,
      uppercase: true,
      trim: true,
      unique: true,
      sparse: true,
    },
    department: {
      type: mongoose.Schema.Types.ObjectId,
      alias: 'departmentId',
      ref: 'Department',
      required: [true, 'Department is required'],
      index: true,
    },
    course: {
      type: mongoose.Schema.Types.ObjectId,
      alias: 'courseId',
      ref: 'Course',
      required: [true, 'Course is required'],
      index: true,
    },
    academicYear: {
      type: String,
      trim: true,
      default: '2026-2027',
    },
    semester: {
      type: Number,
      required: true,
      min: 1,
      max: 12,
      default: 1,
      index: true,
    },
    section: {
      type: String,
      uppercase: true,
      trim: true,
      default: 'A',
    },
    batch: {
      type: String,
      required: [true, 'Batch is required'],
      trim: true,
      default: '2026-2030',
    },
    phone: {
      type: String,
      trim: true,
      default: '',
    },
    enrollmentDate: {
      type: Date,
      alias: 'admissionDate',
      default: Date.now,
    },
    dateOfBirth: {
      type: Date,
      default: null,
    },
    gender: {
      type: String,
      enum: ['MALE', 'FEMALE', 'OTHER'],
      default: 'OTHER',
    },
    address: {
      type: String,
      trim: true,
      default: '',
    },
    guardianName: {
      type: String,
      trim: true,
      default: '',
    },
    guardianPhone: {
      type: String,
      trim: true,
      default: '',
    },
    status: {
      type: String,
      enum: ['ACTIVE', 'INACTIVE', 'GRADUATED', 'SUSPENDED'],
      default: 'ACTIVE',
      index: true,
    },
  },
  { timestamps: true }
);

studentSchema.index({ department: 1, course: 1, semester: 1, section: 1 });
studentSchema.index({ status: 1, createdAt: -1 });

export const Student = mongoose.model('Student', studentSchema);
