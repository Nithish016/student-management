import mongoose from 'mongoose';

const subjectSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      alias: 'subjectName',
      required: [true, 'Subject name is required'],
      trim: true,
    },
    code: {
      type: String,
      alias: 'subjectCode',
      required: [true, 'Subject code is required'],
      unique: true,
      uppercase: true,
      trim: true,
    },
    course: {
      type: mongoose.Schema.Types.ObjectId,
      alias: 'courseId',
      ref: 'Course',
      required: [true, 'Course is required'],
      index: true,
    },
    department: {
      type: mongoose.Schema.Types.ObjectId,
      alias: 'departmentId',
      ref: 'Department',
      required: [true, 'Department is required'],
      index: true,
    },
    semester: {
      type: Number,
      required: [true, 'Semester is required'],
      min: 1,
      max: 12,
      index: true,
    },
    credits: {
      type: Number,
      required: true,
      min: 1,
      max: 10,
      default: 4,
    },
    faculty: {
      type: mongoose.Schema.Types.ObjectId,
      alias: 'facultyId',
      ref: 'Faculty',
      default: null,
      index: true,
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
    },
  },
  { timestamps: true }
);

subjectSchema.index({ course: 1, semester: 1 });

export const Subject = mongoose.model('Subject', subjectSchema);
