import mongoose from 'mongoose';

const submissionFileMetadataSchema = new mongoose.Schema(
  {
    fileName: { type: String, trim: true, default: '' },
    fileSize: { type: Number, default: 0 },
    mimeType: { type: String, trim: true, default: '' },
    publicId: { type: String, trim: true, default: '' },
    storageProvider: {
      type: String,
      enum: ['cloudinary', 'local', 'external', ''],
      default: '',
    },
  },
  { _id: false }
);

const submissionHistorySchema = new mongoose.Schema(
  {
    version: { type: Number, required: true, min: 1 },
    submissionUrl: { type: String, trim: true, default: '' },
    content: { type: String, trim: true, default: '' },
    fileMetadata: { type: submissionFileMetadataSchema, default: () => ({}) },
    submittedAt: { type: Date, default: Date.now },
    status: { type: String, enum: ['SUBMITTED', 'LATE'], default: 'SUBMITTED' },
  },
  { _id: false }
);

const submissionSchema = new mongoose.Schema(
  {
    assignmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Assignment',
      required: [true, 'Assignment is required'],
      index: true,
    },
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Student',
      required: [true, 'Student is required'],
      index: true,
    },
    submissionUrl: {
      type: String,
      trim: true,
      default: '',
    },
    fileMetadata: {
      type: submissionFileMetadataSchema,
      default: () => ({}),
    },
    content: {
      type: String,
      trim: true,
      default: '',
    },
    submittedAt: {
      type: Date,
      default: Date.now,
    },
    history: {
      type: [submissionHistorySchema],
      default: [],
    },
    marks: {
      type: Number,
      min: 0,
      default: null,
    },
    feedback: {
      type: String,
      trim: true,
      default: '',
    },
    status: {
      type: String,
      enum: ['SUBMITTED', 'LATE', 'GRADED'],
      default: 'SUBMITTED',
      index: true,
    },
    gradedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    gradedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

submissionSchema.index({ assignmentId: 1, studentId: 1 }, { unique: true });
submissionSchema.index({ studentId: 1, status: 1 });

export const Submission = mongoose.model('Submission', submissionSchema);
