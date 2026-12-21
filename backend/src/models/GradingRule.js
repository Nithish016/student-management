import mongoose from 'mongoose';

const gradeTierSchema = new mongoose.Schema(
  {
    grade: { type: String, required: true, trim: true, uppercase: true },
    minPercentage: { type: Number, required: true, min: 0, max: 100 },
    maxPercentage: { type: Number, required: true, min: 0, max: 100 },
    gradePoint: { type: Number, required: true, min: 0, max: 10 },
    remarks: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const gradingRuleSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, unique: true },
    isDefault: { type: Boolean, default: true, index: true },
    tiers: {
      type: [gradeTierSchema],
      required: true,
      validate: [(arr) => arr.length > 0, 'At least one grading tier is required'],
    },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export const DEFAULT_GRADE_TIERS = [
  { grade: 'A+', minPercentage: 90, maxPercentage: 100, gradePoint: 10, remarks: 'Outstanding' },
  { grade: 'A', minPercentage: 80, maxPercentage: 89.99, gradePoint: 9, remarks: 'Excellent' },
  { grade: 'B+', minPercentage: 70, maxPercentage: 79.99, gradePoint: 8, remarks: 'Very Good' },
  { grade: 'B', minPercentage: 60, maxPercentage: 69.99, gradePoint: 7, remarks: 'Good' },
  { grade: 'C', minPercentage: 50, maxPercentage: 59.99, gradePoint: 6, remarks: 'Above Average' },
  { grade: 'D', minPercentage: 40, maxPercentage: 49.99, gradePoint: 5, remarks: 'Pass' },
  { grade: 'F', minPercentage: 0, maxPercentage: 39.99, gradePoint: 0, remarks: 'Fail' },
];

export const GradingRule = mongoose.model('GradingRule', gradingRuleSchema);
