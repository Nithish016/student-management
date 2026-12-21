import { Fee } from '../models/Fee.js';
import { FeeStructure } from '../models/FeeStructure.js';
import { Student } from '../models/Student.js';
import { User } from '../models/User.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendResponse } from '../utils/ApiResponse.js';
import { ApiError } from '../utils/ApiError.js';
import { getPagination, buildPaginationMeta } from '../utils/pagination.js';
import { createSystemNotification } from '../services/notificationService.js';
import { streamFeeReceiptPdf } from '../services/pdfService.js';

const computeFeeStatus = (amount, paidAmount, dueDate) => {
  if (paidAmount >= amount) return 'PAID';
  if (paidAmount > 0) return 'PARTIAL';
  if (new Date(dueDate) < new Date()) return 'OVERDUE';
  return 'PENDING';
};

const generateUniqueInvoiceNumber = async () => {
  const year = new Date().getFullYear();
  let seq = (await Fee.countDocuments()) + 1001;
  while (true) {
    const candidate = `INV-${year}-${String(seq).padStart(4, '0')}`;
    if (!(await Fee.exists({ invoiceNumber: candidate }))) return candidate;
    seq += 1;
  }
};

export const getFeeStructures = asyncHandler(async (req, res) => {
  const { course, department, semester, feeType, status } = req.query;
  const filter = {};
  if (course) filter.course = course;
  if (department) filter.department = department;
  if (semester) filter.semester = Number(semester);
  if (feeType) filter.feeType = feeType;
  if (status) filter.status = status;

  if (req.user.role === 'STUDENT') {
    const stu = await Student.findOne({ user: req.user._id });
    if (stu) {
      filter.course = stu.course;
      filter.status = 'ACTIVE';
    }
  }

  const structures = await FeeStructure.find(filter)
    .populate('department', 'name code')
    .populate('course', 'name code')
    .sort({ semester: 1, createdAt: -1 });

  sendResponse(res, 200, 'Fee structures fetched', structures);
});

export const createFeeStructure = asyncHandler(async (req, res) => {
  const structure = await FeeStructure.create({
    ...req.body,
    createdBy: req.user._id,
  });
  const populated = await FeeStructure.findById(structure._id)
    .populate('department', 'name code')
    .populate('course', 'name code');
  sendResponse(res, 201, 'Fee structure created successfully', populated);
});

export const updateFeeStructure = asyncHandler(async (req, res) => {
  const structure = await FeeStructure.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
    runValidators: true,
  })
    .populate('department', 'name code')
    .populate('course', 'name code');
  if (!structure) throw new ApiError(404, 'Fee structure not found');
  sendResponse(res, 200, 'Fee structure updated', structure);
});

export const deleteFeeStructure = asyncHandler(async (req, res) => {
  const structure = await FeeStructure.findByIdAndDelete(req.params.id);
  if (!structure) throw new ApiError(404, 'Fee structure not found');
  sendResponse(res, 200, 'Fee structure deleted');
});

export const applyFeeStructure = asyncHandler(async (req, res) => {
  const structure = await FeeStructure.findById(req.params.id);
  if (!structure) throw new ApiError(404, 'Fee structure not found');

  const students = await Student.find({
    course: structure.course,
    semester: structure.semester,
    status: 'ACTIVE',
  }).populate('user', 'name');

  if (students.length === 0) {
    throw new ApiError(400, 'No active students found for this course and semester');
  }

  let createdCount = 0;
  let skippedCount = 0;
  const recipientUserIds = [];

  for (const stu of students) {
    const exists = await Fee.exists({
      student: stu._id,
      feeStructure: structure._id,
    });
    if (exists) {
      skippedCount += 1;
      continue;
    }

    const invoiceNumber = await generateUniqueInvoiceNumber();
    await Fee.create({
      invoiceNumber,
      feeStructure: structure._id,
      student: stu._id,
      semester: structure.semester,
      academicYear: structure.academicYear,
      feeType: structure.feeType,
      amount: structure.amount,
      paidAmount: 0,
      dueDate: structure.dueDate,
      status: computeFeeStatus(structure.amount, 0, structure.dueDate),
      description: structure.description || structure.title,
      createdBy: req.user._id,
    });
    createdCount += 1;
    if (stu.user?._id) recipientUserIds.push(stu.user._id);
  }

  if (recipientUserIds.length > 0) {
    await createSystemNotification({
      title: `Fee Invoice Issued: ${structure.title}`,
      message: `An invoice of $${structure.amount} (${structure.feeType}) for Semester ${structure.semester} is due on ${new Date(
        structure.dueDate
      ).toLocaleDateString()}.`,
      category: 'FEE',
      type: 'WARNING',
      targetRole: 'SPECIFIC',
      recipients: recipientUserIds,
      createdBy: req.user._id,
      link: '/student/fees',
      sendEmail: true,
      senderName: req.user.name,
      emailDetails: [
        { label: 'Fee Structure', value: structure.title },
        { label: 'Amount Due', value: `$${structure.amount}` },
        { label: 'Due Date', value: new Date(structure.dueDate).toLocaleDateString('en-US') },
      ],
    });
  }

  sendResponse(res, 201, `Generated ${createdCount} invoices (${skippedCount} already existed)`, {
    createdCount,
    skippedCount,
  });
});

export const getFees = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const { search, student, status, feeType, semester, all } = req.query;

  const filter = {};
  if (status) filter.status = status;
  if (feeType) filter.feeType = feeType;
  if (semester) filter.semester = Number(semester);

  if (req.user.role === 'STUDENT') {
    const stu = await Student.findOne({ user: req.user._id });
    if (!stu) throw new ApiError(404, 'Student profile not found');
    filter.student = stu._id;
  } else if (student) {
    filter.student = student;
  }

  if (search) {
    const matchingUsers = await User.find({
      role: 'STUDENT',
      name: { $regex: search, $options: 'i' },
    }).select('_id');
    const matchingStudents = await Student.find({
      $or: [
        { studentId: { $regex: search, $options: 'i' } },
        { user: { $in: matchingUsers.map((u) => u._id) } },
      ],
    }).select('_id');
    filter.$or = [
      { invoiceNumber: { $regex: search, $options: 'i' } },
      { description: { $regex: search, $options: 'i' } },
      { student: { $in: matchingStudents.map((s) => s._id) } },
    ];
  }

  const query = Fee.find(filter)
    .populate({
      path: 'student',
      select: 'studentId semester',
      populate: [
        { path: 'user', select: 'name email phone' },
        { path: 'course', select: 'name code' },
        { path: 'department', select: 'name code' },
      ],
    })
    .populate('payments.recordedBy', 'name role')
    .sort({ createdAt: -1 });

  if (all === 'true') {
    const items = await query;
    return sendResponse(res, 200, 'Fee records fetched', items);
  }

  const [fees, total, summaryAgg] = await Promise.all([
    query.skip(skip).limit(limit),
    Fee.countDocuments(filter),
    Fee.aggregate([
      { $match: filter },
      {
        $group: {
          _id: null,
          totalAmount: { $sum: '$amount' },
          totalPaid: { $sum: '$paidAmount' },
        },
      },
    ]),
  ]);

  const summary = summaryAgg[0] || { totalAmount: 0, totalPaid: 0 };
  const pagination = buildPaginationMeta(total, page, limit);

  sendResponse(res, 200, 'Fee records fetched', fees, {
    ...pagination,
    summary: {
      totalAmount: summary.totalAmount,
      totalPaid: summary.totalPaid,
      totalPending: Math.max(0, summary.totalAmount - summary.totalPaid),
    },
  });
});

export const getFeeAnalytics = asyncHandler(async (_req, res) => {
  const [byType, byStatus, studentLedger] = await Promise.all([
    Fee.aggregate([
      {
        $group: {
          _id: '$feeType',
          billed: { $sum: '$amount' },
          collected: { $sum: '$paidAmount' },
          count: { $sum: 1 },
        },
      },
      {
        $project: {
          _id: 0,
          feeType: '$_id',
          billed: 1,
          collected: 1,
          pending: { $subtract: ['$billed', '$collected'] },
          count: 1,
        },
      },
      { $sort: { billed: -1 } },
    ]),
    Fee.aggregate([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          amount: { $sum: '$amount' },
        },
      },
      {
        $project: {
          _id: 0,
          status: '$_id',
          count: 1,
          amount: 1,
        },
      },
    ]),
    Fee.aggregate([
      {
        $group: {
          _id: '$student',
          totalBilled: { $sum: '$amount' },
          totalPaid: { $sum: '$paidAmount' },
          invoiceCount: { $sum: 1 },
        },
      },
      {
        $lookup: {
          from: 'students',
          localField: '_id',
          foreignField: '_id',
          as: 'stu',
        },
      },
      { $unwind: '$stu' },
      {
        $lookup: {
          from: 'users',
          localField: 'stu.user',
          foreignField: '_id',
          as: 'usr',
        },
      },
      { $unwind: '$usr' },
      {
        $lookup: {
          from: 'courses',
          localField: 'stu.course',
          foreignField: '_id',
          as: 'crs',
        },
      },
      { $unwind: '$crs' },
      {
        $project: {
          _id: 0,
          studentObjectId: '$_id',
          studentId: '$stu.studentId',
          name: '$usr.name',
          email: '$usr.email',
          courseCode: '$crs.code',
          semester: '$stu.semester',
          totalBilled: 1,
          totalPaid: 1,
          pendingAmount: { $subtract: ['$totalBilled', '$totalPaid'] },
          invoiceCount: 1,
        },
      },
      { $sort: { pendingAmount: -1 } },
    ]),
  ]);

  sendResponse(res, 200, 'Fee analytics fetched', {
    byType,
    byStatus,
    studentLedger,
  });
});

export const createFee = asyncHandler(async (req, res) => {
  const studentDoc = await Student.findById(req.body.student).populate('user', 'name');
  if (!studentDoc) throw new ApiError(404, 'Student not found');

  const invoiceNumber = await generateUniqueInvoiceNumber();
  const status = computeFeeStatus(req.body.amount, 0, req.body.dueDate);

  const fee = await Fee.create({
    ...req.body,
    invoiceNumber,
    paidAmount: 0,
    status,
    createdBy: req.user._id,
  });

  await createSystemNotification({
    title: `New Fee Invoice: ${invoiceNumber}`,
    message: `A ${req.body.feeType} fee of $${req.body.amount} for Semester ${req.body.semester} is due on ${new Date(
      req.body.dueDate
    ).toLocaleDateString()}.`,
    category: 'FEE',
    type: 'WARNING',
    targetRole: 'SPECIFIC',
    recipients: [studentDoc.user._id],
    createdBy: req.user._id,
    link: '/student/fees',
    sendEmail: true,
    senderName: req.user.name,
    emailDetails: [
      { label: 'Invoice', value: invoiceNumber },
      { label: 'Fee Type', value: req.body.feeType },
      { label: 'Amount Due', value: `$${req.body.amount}` },
      { label: 'Due Date', value: new Date(req.body.dueDate).toLocaleDateString('en-US') },
    ],
  });

  const populated = await Fee.findById(fee._id).populate({
    path: 'student',
    select: 'studentId semester',
    populate: [
      { path: 'user', select: 'name email' },
      { path: 'course', select: 'name code' },
    ],
  });

  sendResponse(res, 201, 'Fee invoice created successfully', populated);
});

export const recordPayment = asyncHandler(async (req, res) => {
  if (req.user.role !== 'ADMIN') {
    throw new ApiError(
      403,
      'Online payment gateway integration is not configured. Verified payments can only be recorded by an administrator.'
    );
  }

  const fee = await Fee.findById(req.params.id).populate('student');
  if (!fee) throw new ApiError(404, 'Fee invoice not found');

  const remaining = fee.amount - fee.paidAmount;
  if (remaining <= 0) {
    throw new ApiError(400, 'This fee invoice is already fully paid');
  }
  if (req.body.amount > remaining) {
    throw new ApiError(400, `Payment amount exceeds remaining balance ($${remaining.toFixed(2)})`);
  }

  const receiptNumber = `RCPT-${new Date().getFullYear()}-${Date.now().toString().slice(-6)}`;

  fee.payments.push({
    receiptNumber,
    amount: req.body.amount,
    paymentDate: new Date(),
    method: req.body.method,
    transactionId: req.body.transactionId,
    verificationSource: 'MANUAL_ADMIN_ENTRY',
    remarks: req.body.remarks || '',
    recordedBy: req.user._id,
  });

  fee.paidAmount = Number((fee.paidAmount + req.body.amount).toFixed(2));
  fee.status = computeFeeStatus(fee.amount, fee.paidAmount, fee.dueDate);
  await fee.save();

  await createSystemNotification({
    title: `Payment Recorded: ${fee.invoiceNumber}`,
    message: `Accounts office recorded $${req.body.amount} via ${req.body.method} (Receipt: ${receiptNumber}).`,
    category: 'FEE',
    type: 'SUCCESS',
    targetRole: 'SPECIFIC',
    recipients: [fee.student.user],
    createdBy: req.user._id,
    link: '/student/fees',
    sendEmail: true,
    senderName: req.user.name,
    emailDetails: [
      { label: 'Receipt #', value: receiptNumber },
      { label: 'Amount Paid', value: `$${req.body.amount}` },
      { label: 'Method', value: req.body.method },
    ],
  });

  const populated = await Fee.findById(fee._id)
    .populate({
      path: 'student',
      select: 'studentId semester',
      populate: [
        { path: 'user', select: 'name email' },
        { path: 'course', select: 'name code' },
      ],
    })
    .populate('payments.recordedBy', 'name role');

  sendResponse(res, 200, 'Payment entry recorded by administrator', populated);
});

export const getPaymentReceipt = asyncHandler(async (req, res) => {
  const fee = await Fee.findById(req.params.id)
    .populate({
      path: 'student',
      select: 'studentId semester batch',
      populate: [
        { path: 'user', select: 'name email phone' },
        { path: 'course', select: 'name code' },
        { path: 'department', select: 'name code' },
      ],
    })
    .populate('payments.recordedBy', 'name role');

  if (!fee) throw new ApiError(404, 'Fee invoice not found');

  if (req.user.role === 'STUDENT' && String(fee.student?.user?._id) !== String(req.user._id)) {
    throw new ApiError(403, 'Access denied to this receipt');
  }

  const payment = fee.payments.id(req.params.paymentId);
  if (!payment) throw new ApiError(404, 'Payment receipt not found');

  sendResponse(res, 200, 'Payment receipt fetched', {
    receiptNumber: payment.receiptNumber || `RCPT-${String(payment._id).slice(-6).toUpperCase()}`,
    invoiceNumber: fee.invoiceNumber,
    feeType: fee.feeType,
    academicYear: fee.academicYear,
    semester: fee.semester,
    description: fee.description,
    invoiceTotal: fee.amount,
    invoicePaidTotal: fee.paidAmount,
    invoiceRemainingBalance: Math.max(0, fee.amount - fee.paidAmount),
    invoiceStatus: fee.status,
    student: {
      studentId: fee.student?.studentId,
      name: fee.student?.user?.name,
      email: fee.student?.user?.email,
      course: fee.student?.course?.name,
      department: fee.student?.department?.name,
    },
    payment: {
      amount: payment.amount,
      paymentDate: payment.paymentDate,
      method: payment.method,
      transactionId: payment.transactionId,
      verificationSource: payment.verificationSource || 'MANUAL_ADMIN_ENTRY',
      remarks: payment.remarks,
      recordedBy: payment.recordedBy?.name || 'Accounts Administrator',
    },
  });
});

export const getPaymentReceiptPdf = asyncHandler(async (req, res) => {
  const fee = await Fee.findById(req.params.id)
    .populate({
      path: 'student',
      select: 'studentId semester batch',
      populate: [
        { path: 'user', select: 'name email phone' },
        { path: 'course', select: 'name code' },
        { path: 'department', select: 'name code' },
      ],
    })
    .populate('payments.recordedBy', 'name role');

  if (!fee) throw new ApiError(404, 'Fee invoice not found');

  if (req.user.role === 'STUDENT' && String(fee.student?.user?._id) !== String(req.user._id)) {
    throw new ApiError(403, 'Access denied to this receipt');
  }

  const payment = fee.payments.id(req.params.paymentId);
  if (!payment) throw new ApiError(404, 'Payment receipt not found');

  const receiptPayload = {
    receiptNumber: payment.receiptNumber || `RCPT-${String(payment._id).slice(-6).toUpperCase()}`,
    invoiceNumber: fee.invoiceNumber,
    feeType: fee.feeType,
    academicYear: fee.academicYear,
    semester: fee.semester,
    description: fee.description,
    invoiceTotal: fee.amount,
    invoicePaidTotal: fee.paidAmount,
    invoiceRemainingBalance: Math.max(0, fee.amount - fee.paidAmount),
    invoiceStatus: fee.status,
    student: {
      studentId: fee.student?.studentId,
      name: fee.student?.user?.name,
      email: fee.student?.user?.email,
      course: fee.student?.course?.name,
      department: fee.student?.department?.name,
    },
    payment: {
      amount: payment.amount,
      paymentDate: payment.paymentDate,
      method: payment.method,
      transactionId: payment.transactionId,
      verificationSource: payment.verificationSource || 'MANUAL_ADMIN_ENTRY',
      remarks: payment.remarks,
      recordedBy: payment.recordedBy?.name || 'Accounts Administrator',
    },
  };

  streamFeeReceiptPdf(receiptPayload, res);
});

export const deleteFee = asyncHandler(async (req, res) => {
  const fee = await Fee.findByIdAndDelete(req.params.id);
  if (!fee) throw new ApiError(404, 'Fee invoice not found');
  sendResponse(res, 200, 'Fee invoice deleted');
});
