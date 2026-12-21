import mongoose from 'mongoose';

const fileMetadataSchema = new mongoose.Schema(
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

const assignmentSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Assignment title is required'],
      trim: true,
      maxlength: [200, 'Title cannot exceed 200 characters'],
    },
    description: {
      type: String,
      required: [true, 'Assignment description is required'],
      trim: true,
    },
    instructions: {
      type: String,
      trim: true,
      default: '',
    },
    departmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      index: true,
    },
    courseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Course',
      index: true,
    },
    semester: {
      type: Number,
      min: 1,
      max: 12,
    },
    subjectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subject',
      required: [true, 'Subject is required'],
      index: true,
    },
    facultyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Faculty',
      required: [true, 'Faculty is required'],
      index: true,
    },
    dueDate: {
      type: Date,
      required: [true, 'Due date is required'],
      index: true,
    },
    allowLateSubmission: {
      type: Boolean,
      default: false,
    },
    attachmentUrl: {
      type: String,
      trim: true,
      default: '',
    },
    attachmentMetadata: {
      type: fileMetadataSchema,
      default: () => ({}),
    },
    maxMarks: {
      type: Number,
      required: true,
      min: 1,
      default: 100,
    },
    status: {
      type: String,
      enum: ['DRAFT', 'PUBLISHED', 'CLOSED'],
      default: 'PUBLISHED',
      index: true,
    },
  },
  { timestamps: true }
);

assignmentSchema.index({ subjectId: 1, dueDate: 1 });
assignmentSchema.index({ facultyId: 1, createdAt: -1 });
assignmentSchema.index({ courseId: 1, semester: 1, status: 1 });

export const Assignment = mongoose.model('Assignment', assignmentSchema);
