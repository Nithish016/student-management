import mongoose from 'mongoose';

const marksSchema = new mongoose.Schema(
  {
    examination: {
      type: mongoose.Schema.Types.ObjectId,
      alias: 'examinationId',
      ref: 'Examination',
      required: true,
      index: true,
    },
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
    marksObtained: {
      type: Number,
      required: true,
      min: 0,
    },
    maxMarks: {
      type: Number,
      required: true,
      min: 1,
    },
    percentage: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
    },
    grade: {
      type: String,
      trim: true,
      default: 'F',
    },
    status: {
      type: String,
      enum: ['PASS', 'FAIL', 'ABSENT'],
      required: true,
    },
    remarks: {
      type: String,
      trim: true,
      default: '',
    },
    enteredBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  { timestamps: true }
);

marksSchema.index({ examination: 1, student: 1 }, { unique: true });

export const Marks = mongoose.model('Marks', marksSchema);
