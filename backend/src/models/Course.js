import mongoose from 'mongoose';

const courseSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      alias: 'courseName',
      required: [true, 'Course name is required'],
      trim: true,
    },
    code: {
      type: String,
      alias: 'courseCode',
      required: [true, 'Course code is required'],
      unique: true,
      uppercase: true,
      trim: true,
    },
    department: {
      type: mongoose.Schema.Types.ObjectId,
      alias: 'departmentId',
      ref: 'Department',
      required: [true, 'Department is required'],
      index: true,
    },
    durationYears: {
      type: Number,
      alias: 'duration',
      required: true,
      min: 1,
      max: 6,
      default: 4,
    },
    totalSemesters: {
      type: Number,
      required: true,
      min: 1,
      max: 12,
      default: 8,
    },
    credits: {
      type: Number,
      min: 1,
      default: 160,
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    status: {
      type: String,
      enum: ['ACTIVE', 'INACTIVE'],
      default: 'ACTIVE',
      index: true,
    },
  },
  { timestamps: true }
);

courseSchema.index({ department: 1, status: 1 });

export const Course = mongoose.model('Course', courseSchema);
