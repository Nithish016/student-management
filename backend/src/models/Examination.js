import mongoose from 'mongoose';

const examinationSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      alias: 'examName',
      required: [true, 'Examination name is required'],
      trim: true,
    },
    examType: {
      type: String,
      enum: ['MIDTERM', 'FINAL', 'QUIZ', 'PRACTICAL', 'ASSIGNMENT'],
      required: true,
      index: true,
    },
    department: {
      type: mongoose.Schema.Types.ObjectId,
      alias: 'departmentId',
      ref: 'Department',
      required: true,
      index: true,
    },
    course: {
      type: mongoose.Schema.Types.ObjectId,
      alias: 'courseId',
      ref: 'Course',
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
    semester: {
      type: Number,
      required: true,
      min: 1,
      max: 12,
    },
    section: {
      type: String,
      uppercase: true,
      trim: true,
      default: 'A',
    },
    date: {
      type: Date,
      alias: 'examDate',
      required: true,
    },
    maxMarks: {
      type: Number,
      required: true,
      min: 1,
      default: 100,
    },
    passingMarks: {
      type: Number,
      required: true,
      min: 0,
      default: 40,
    },
    academicYear: {
      type: String,
      required: true,
      trim: true,
      default: '2026-2027',
    },
    status: {
      type: String,
      enum: ['SCHEDULED', 'ONGOING', 'COMPLETED', 'PUBLISHED'],
      default: 'SCHEDULED',
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  { timestamps: true }
);

examinationSchema.index({ course: 1, semester: 1, date: -1 });

export const Examination = mongoose.model('Examination', examinationSchema);
