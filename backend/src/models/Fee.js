import mongoose from 'mongoose';

const paymentRecordSchema = new mongoose.Schema(
  {
    receiptNumber: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },
    amount: {
      type: Number,
      required: true,
      min: 0.01,
    },
    paymentDate: {
      type: Date,
      default: Date.now,
    },
    method: {
      type: String,
      enum: ['CASH', 'CARD', 'BANK_TRANSFER', 'UPI', 'CHEQUE'],
      default: 'BANK_TRANSFER',
    },
    transactionId: {
      type: String,
      trim: true,
      default: '',
    },
    verificationSource: {
      type: String,
      enum: ['MANUAL_ADMIN_ENTRY', 'GATEWAY_WEBHOOK'],
      default: 'MANUAL_ADMIN_ENTRY',
    },
    remarks: {
      type: String,
      trim: true,
      default: '',
    },
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  { _id: true }
);

const feeSchema = new mongoose.Schema(
  {
    invoiceNumber: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    feeStructure: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FeeStructure',
      default: null,
    },
    student: {
      type: mongoose.Schema.Types.ObjectId,
      alias: 'studentId',
      ref: 'Student',
      required: true,
      index: true,
    },
    semester: {
      type: Number,
      required: true,
      min: 1,
      max: 12,
    },
    academicYear: {
      type: String,
      required: true,
      trim: true,
      default: '2026-2027',
    },
    feeType: {
      type: String,
      enum: ['TUITION', 'HOSTEL', 'EXAM', 'LIBRARY', 'LAB', 'TRANSPORT', 'OTHER'],
      default: 'TUITION',
    },
    amount: {
      type: Number,
      alias: 'totalAmount',
      required: true,
      min: 0,
    },
    paidAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    dueAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    dueDate: {
      type: Date,
      required: true,
    },
    status: {
      type: String,
      alias: 'paymentStatus',
      enum: ['PENDING', 'PARTIAL', 'PAID', 'OVERDUE'],
      default: 'PENDING',
      index: true,
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    payments: {
      type: [paymentRecordSchema],
      alias: 'transactions',
      default: [],
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  { timestamps: true }
);

feeSchema.pre('validate', function (next) {
  const total = Number(this.amount) || 0;
  const paid = Number(this.paidAmount) || 0;
  this.dueAmount = Math.max(0, Number((total - paid).toFixed(2)));
  next();
});

feeSchema.index({ student: 1, status: 1, dueDate: 1 });

export const Fee = mongoose.model('Fee', feeSchema);
