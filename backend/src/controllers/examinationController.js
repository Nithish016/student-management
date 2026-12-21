import { Examination } from '../models/Examination.js';
import { Marks } from '../models/Marks.js';
import { GradingRule, DEFAULT_GRADE_TIERS } from '../models/GradingRule.js';
import { Faculty } from '../models/Faculty.js';
import { Subject } from '../models/Subject.js';
import { Student } from '../models/Student.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendResponse } from '../utils/ApiResponse.js';
import { ApiError } from '../utils/ApiError.js';
import { getPagination, buildPaginationMeta } from '../utils/pagination.js';
import { normalizeUtcDate } from '../utils/academicHelpers.js';
import { createSystemNotification } from '../services/notificationService.js';

export const getOrCreateDefaultGradingRule = async () => {
  let rule = await GradingRule.findOne({ isDefault: true });
  if (!rule) {
    rule = await GradingRule.create({
      name: 'Standard College Grading Scale',
      isDefault: true,
      tiers: DEFAULT_GRADE_TIERS,
    });
  }
  return rule;
};

export const getGradingRules = asyncHandler(async (_req, res) => {
  const rule = await getOrCreateDefaultGradingRule();
  sendResponse(res, 200, 'Grading rules fetched', rule);
});

export const updateGradingRules = asyncHandler(async (req, res) => {
  let rule = await GradingRule.findOne({ isDefault: true });
  if (!rule) {
    rule = await GradingRule.create({
      name: 'Standard College Grading Scale',
      isDefault: true,
      tiers: req.body.tiers,
      updatedBy: req.user._id,
    });
  } else {
    rule.tiers = req.body.tiers;
    rule.updatedBy = req.user._id;
    await rule.save();
  }
  sendResponse(res, 200, 'Grading rules updated successfully', rule);
});

export const getExaminations = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const { search, department, course, subject, semester, section, date, examType, status, all } = req.query;

  const filter = {};
  if (department) filter.department = department;
  if (course) filter.course = course;
  if (subject) filter.subject = subject;
  if (semester) filter.semester = Number(semester);
  if (section) filter.section = section.toUpperCase();
  if (examType) filter.examType = examType;
  if (status) filter.status = status;
  if (date) {
    const start = normalizeUtcDate(date);
    const end = new Date(start.getTime() + 86400000 - 1);
    filter.date = { $gte: start, $lte: end };
  }

  if (req.user.role === 'STUDENT') {
    const stu = await Student.findOne({ user: req.user._id });
    if (stu) {
      filter.course = stu.course;
    }
  } else if (req.user.role === 'FACULTY' && req.query.mine === 'true') {
    const fac = await Faculty.findOne({ user: req.user._id });
    if (fac) {
      const assigned = await Subject.find({ faculty: fac._id }).select('_id');
      filter.subject = { $in: assigned.map((s) => s._id) };
    }
  }

  if (search) {
    filter.title = { $regex: search, $options: 'i' };
  }

  const query = Examination.find(filter)
    .populate('department', 'name code')
    .populate('course', 'name code')
    .populate('subject', 'name code')
    .sort({ date: -1 });

  if (all === 'true') {
    const items = await query;
    return sendResponse(res, 200, 'Examinations fetched', items);
  }

  const [exams, total] = await Promise.all([
    query.skip(skip).limit(limit),
    Examination.countDocuments(filter),
  ]);

  const enriched = await Promise.all(
    exams.map(async (exam) => {
      const marksCount = await Marks.countDocuments({ examination: exam._id });
      return { ...exam.toObject(), marksCount };
    })
  );

  sendResponse(res, 200, 'Examinations fetched', enriched, buildPaginationMeta(total, page, limit));
});

export const createExamination = asyncHandler(async (req, res) => {
  if (req.body.passingMarks > req.body.maxMarks) {
    throw new ApiError(400, 'Passing marks cannot exceed maximum marks');
  }

  const exam = await Examination.create({
    ...req.body,
    createdBy: req.user._id,
  });

  const populated = await Examination.findById(exam._id)
    .populate('department', 'name code')
    .populate('course', 'name code')
    .populate('subject', 'name code');

  await createSystemNotification({
    title: `Examination Scheduled: ${populated.title}`,
    message: `${populated.subject?.code || ''} ${populated.subject?.name || ''} (${populated.examType}) is scheduled on ${new Date(populated.date).toLocaleDateString('en-US')}.`,
    category: 'EXAMINATION',
    type: 'INFO',
    targetRole: 'CLASS',
    targetCourse: populated.course?._id || exam.course,
    targetSemester: populated.semester,
    targetSection: populated.section || 'A',
    createdBy: req.user._id,
    link: '/student/marks',
    sendEmail: true,
    senderName: req.user.name,
    emailDetails: [
      { label: 'Subject', value: `${populated.subject?.code || ''} — ${populated.subject?.name || ''}` },
      { label: 'Exam Type', value: populated.examType },
      { label: 'Exam Date', value: new Date(populated.date).toLocaleDateString('en-US') },
      { label: 'Max Marks', value: String(populated.maxMarks) },
    ],
  });

  sendResponse(res, 201, 'Examination schedule created successfully', populated);
});

export const updateExamination = asyncHandler(async (req, res) => {
  const existing = await Examination.findById(req.params.id);
  if (!existing) throw new ApiError(404, 'Examination not found');

  const prevStatus = existing.status;
  const updated = await Examination.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
    runValidators: true,
  })
    .populate('department', 'name code')
    .populate('course', 'name code')
    .populate('subject', 'name code');

  if (prevStatus !== 'PUBLISHED' && updated.status === 'PUBLISHED') {
    await createSystemNotification({
      title: `Exam Results Published: ${updated.title}`,
      message: `Results for ${updated.subject?.name || 'your examination'} (${updated.examType}) are now available in the portal.`,
      category: 'RESULT',
      type: 'SUCCESS',
      targetRole: 'CLASS',
      targetCourse: updated.course?._id || updated.course,
      targetSemester: updated.semester,
      targetSection: updated.section || 'A',
      createdBy: req.user._id,
      link: '/student/marks',
      sendEmail: true,
      senderName: req.user.name,
      emailDetails: [
        { label: 'Examination', value: updated.title },
        { label: 'Subject', value: updated.subject?.name || '' },
        { label: 'Type', value: updated.examType },
      ],
    });
  }

  sendResponse(res, 200, 'Examination updated successfully', updated);
});

export const deleteExamination = asyncHandler(async (req, res) => {
  const exam = await Examination.findById(req.params.id);
  if (!exam) throw new ApiError(404, 'Examination not found');

  await Promise.all([Marks.deleteMany({ examination: exam._id }), exam.deleteOne()]);
  sendResponse(res, 200, 'Examination and associated marks deleted');
});
