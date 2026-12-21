import { Marks } from '../models/Marks.js';
import { Examination } from '../models/Examination.js';
import { Student } from '../models/Student.js';
import { Faculty } from '../models/Faculty.js';
import { Subject } from '../models/Subject.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendResponse } from '../utils/ApiResponse.js';
import { ApiError } from '../utils/ApiError.js';
import { getPagination, buildPaginationMeta } from '../utils/pagination.js';
import { calculateGrade } from '../utils/academicHelpers.js';
import { getOrCreateDefaultGradingRule } from './examinationController.js';
import { streamAcademicReportPdf } from '../services/pdfService.js';

export const enterBulkMarks = asyncHandler(async (req, res) => {
  const { examination: examId, entries } = req.body;

  const exam = await Examination.findById(examId).populate('subject');
  if (!exam) throw new ApiError(404, 'Examination not found');

  if (req.user.role === 'FACULTY') {
    const fac = await Faculty.findOne({ user: req.user._id });
    if (exam.subject?.faculty && (!fac || String(exam.subject.faculty) !== String(fac._id))) {
      throw new ApiError(403, 'You are not assigned to enter marks for this subject');
    }
  }

  for (const entry of entries) {
    if (entry.marksObtained > exam.maxMarks) {
      throw new ApiError(400, `Marks obtained (${entry.marksObtained}) cannot exceed max marks (${exam.maxMarks})`);
    }
  }

  const gradingRule = await getOrCreateDefaultGradingRule();

  const ops = entries.map((entry) => {
    const computed = calculateGrade(
      entry.status === 'ABSENT' ? 0 : entry.marksObtained,
      exam.maxMarks,
      exam.passingMarks,
      entry.status === 'ABSENT' ? 'ABSENT' : null,
      gradingRule.tiers
    );

    return {
      updateOne: {
        filter: { examination: exam._id, student: entry.student },
        update: {
          $set: {
            subject: exam.subject._id,
            marksObtained: entry.status === 'ABSENT' ? 0 : entry.marksObtained,
            maxMarks: exam.maxMarks,
            percentage: computed.percentage,
            grade: computed.grade,
            status: computed.status,
            remarks: entry.remarks || '',
            enteredBy: req.user._id,
          },
        },
        upsert: true,
      },
    };
  });

  await Marks.bulkWrite(ops);

  const saved = await Marks.find({ examination: exam._id })
    .populate({
      path: 'student',
      select: 'studentId semester section',
      populate: { path: 'user', select: 'name email' },
    })
    .populate('subject', 'name code')
    .populate('examination', 'title examType maxMarks passingMarks status');

  sendResponse(res, 200, 'Marks saved successfully', saved);
});

export const getMarks = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const { examination, student, subject, status, all } = req.query;

  const filter = {};
  if (examination) filter.examination = examination;
  if (subject) filter.subject = subject;
  if (status) filter.status = status;

  if (req.user.role === 'STUDENT') {
    const stu = await Student.findOne({ user: req.user._id });
    if (!stu) throw new ApiError(404, 'Student profile not found');
    filter.student = stu._id;
    const publishedExams = await Examination.find({ status: 'PUBLISHED' }).select('_id');
    const publishedIds = publishedExams.map((e) => e._id);
    if (examination) {
      if (!publishedIds.some((id) => String(id) === String(examination))) {
        return sendResponse(res, 200, 'Marks fetched', [], buildPaginationMeta(0, page, limit));
      }
    } else {
      filter.examination = { $in: publishedIds };
    }
  } else if (student) {
    filter.student = student;
  }

  if (req.user.role === 'FACULTY' && !subject && !examination) {
    const fac = await Faculty.findOne({ user: req.user._id });
    if (fac) {
      const assignedSubjects = await Subject.find({ faculty: fac._id }).select('_id');
      if (assignedSubjects.length > 0) {
        filter.subject = { $in: assignedSubjects.map((s) => s._id) };
      }
    }
  }

  const query = Marks.find(filter)
    .populate({
      path: 'student',
      select: 'studentId semester section',
      populate: { path: 'user', select: 'name email' },
    })
    .populate('subject', 'name code credits semester')
    .populate('examination', 'title examType date maxMarks passingMarks status academicYear')
    .sort({ createdAt: -1 });

  if (all === 'true') {
    const items = await query;
    return sendResponse(res, 200, 'Marks fetched', items);
  }

  const [marks, total] = await Promise.all([
    query.skip(skip).limit(limit),
    Marks.countDocuments(filter),
  ]);

  sendResponse(res, 200, 'Marks fetched', marks, buildPaginationMeta(total, page, limit));
});

export const getPerformanceAnalytics = asyncHandler(async (req, res) => {
  const { subject, examination } = req.query;
  const filter = {};
  if (subject) filter.subject = subject;
  if (examination) filter.examination = examination;

  if (req.user.role === 'STUDENT') {
    const stu = await Student.findOne({ user: req.user._id });
    if (!stu) throw new ApiError(404, 'Student profile not found');
    const publishedExams = await Examination.find({ status: 'PUBLISHED' }).select('_id');
    filter.student = stu._id;
    filter.examination = { $in: publishedExams.map((e) => e._id) };
  } else if (req.user.role === 'FACULTY' && !subject && !examination) {
    const fac = await Faculty.findOne({ user: req.user._id });
    if (fac) {
      const assigned = await Subject.find({ faculty: fac._id }).select('_id');
      if (assigned.length > 0) filter.subject = { $in: assigned.map((s) => s._id) };
    }
  }

  const records = await Marks.find(filter)
    .populate('subject', 'name code')
    .populate('examination', 'title examType');

  const totalEntries = records.length;
  const passCount = records.filter((r) => r.status === 'PASS').length;
  const failCount = records.filter((r) => r.status === 'FAIL').length;
  const absentCount = records.filter((r) => r.status === 'ABSENT').length;
  const averagePercentage =
    totalEntries > 0
      ? Number((records.reduce((acc, r) => acc + r.percentage, 0) / totalEntries).toFixed(1))
      : 0;
  const highestPercentage =
    totalEntries > 0 ? Math.max(...records.map((r) => r.percentage)) : 0;

  const gradeOrder = ['A+', 'A', 'B+', 'B', 'C', 'D', 'F', 'AB'];
  const gradeMap = new Map(gradeOrder.map((g) => [g, 0]));
  const subjectMap = new Map();

  for (const r of records) {
    gradeMap.set(r.grade, (gradeMap.get(r.grade) || 0) + 1);
    if (r.subject) {
      const key = r.subject.code;
      if (!subjectMap.has(key)) {
        subjectMap.set(key, { code: key, name: r.subject.name, total: 0, sumPct: 0, passed: 0 });
      }
      const s = subjectMap.get(key);
      s.total += 1;
      s.sumPct += r.percentage;
      if (r.status === 'PASS') s.passed += 1;
    }
  }

  const gradeDistribution = gradeOrder
    .map((grade) => ({ grade, count: gradeMap.get(grade) || 0 }))
    .filter((g) => g.count > 0);

  const bySubject = Array.from(subjectMap.values()).map((s) => ({
    code: s.code,
    name: s.name,
    avgPercentage: Number((s.sumPct / s.total).toFixed(1)),
    passRate: Number(((s.passed / s.total) * 100).toFixed(1)),
    entries: s.total,
  }));

  sendResponse(res, 200, 'Performance analytics fetched', {
    summary: {
      totalEntries,
      passCount,
      failCount,
      absentCount,
      passRate: totalEntries > 0 ? Number(((passCount / totalEntries) * 100).toFixed(1)) : 0,
      averagePercentage,
      highestPercentage,
    },
    gradeDistribution,
    bySubject,
  });
});

const buildStudentAcademicReportData = async (req) => {
  let targetStudentId = req.params.studentId;
  let student;

  if (req.user.role === 'STUDENT') {
    student = await Student.findOne({ user: req.user._id })
      .populate('user', 'name email')
      .populate('department', 'name code')
      .populate('course', 'name code');
    if (!student) throw new ApiError(404, 'Student profile not found');
    if (targetStudentId !== 'me' && String(student._id) !== String(targetStudentId)) {
      throw new ApiError(403, 'You can only generate your own academic performance report');
    }
  } else {
    student = await Student.findById(targetStudentId)
      .populate('user', 'name email')
      .populate('department', 'name code')
      .populate('course', 'name code');
    if (!student) throw new ApiError(404, 'Student not found');
  }

  const examFilter = req.user.role === 'STUDENT' ? { status: 'PUBLISHED' } : {};
  const allowedExams = await Examination.find(examFilter).select('_id');
  const gradingRule = await getOrCreateDefaultGradingRule();
  const tierPointMap = new Map(gradingRule.tiers.map((t) => [t.grade, t.gradePoint]));

  const marksRecords = await Marks.find({
    student: student._id,
    examination: { $in: allowedExams.map((e) => e._id) },
  })
    .populate('subject', 'name code credits')
    .populate('examination', 'title examType date maxMarks passingMarks status')
    .sort({ createdAt: -1 });

  const totalExams = marksRecords.length;
  const passCount = marksRecords.filter((m) => m.status === 'PASS').length;
  const averagePercentage =
    totalExams > 0
      ? Number((marksRecords.reduce((acc, m) => acc + m.percentage, 0) / totalExams).toFixed(1))
      : 0;
  const gpa =
    totalExams > 0
      ? Number(
          (
            marksRecords.reduce((acc, m) => acc + (tierPointMap.get(m.grade) ?? 0), 0) / totalExams
          ).toFixed(2)
        )
      : 0;

  return {
    student: {
      _id: student._id,
      studentId: student.studentId,
      name: student.user?.name || 'Student',
      email: student.user?.email || '',
      department: student.department?.name || '',
      course: student.course?.name || '',
      semester: student.semester,
      section: student.section || 'A',
    },
    summary: {
      totalExams,
      passCount,
      failCount: marksRecords.filter((m) => m.status === 'FAIL').length,
      passRate: totalExams > 0 ? Number(((passCount / totalExams) * 100).toFixed(1)) : 0,
      averagePercentage,
      gpa,
    },
    marks: marksRecords.map((m) => ({
      _id: m._id,
      examTitle: m.examination?.title || 'Exam',
      examType: m.examination?.examType || '',
      examDate: m.examination?.date,
      subjectCode: m.subject?.code || '',
      subjectName: m.subject?.name || '',
      marksObtained: m.marksObtained,
      maxMarks: m.maxMarks,
      percentage: m.percentage,
      grade: m.grade,
      status: m.status,
    })),
  };
};

export const getStudentPerformanceReport = asyncHandler(async (req, res) => {
  const report = await buildStudentAcademicReportData(req);
  sendResponse(res, 200, 'Individual academic report fetched', report);
});

export const getStudentPerformanceReportPdf = asyncHandler(async (req, res) => {
  const report = await buildStudentAcademicReportData(req);
  streamAcademicReportPdf(report, res);
});

export const deleteMarks = asyncHandler(async (req, res) => {
  const record = await Marks.findByIdAndDelete(req.params.id);
  if (!record) throw new ApiError(404, 'Marks record not found');
  sendResponse(res, 200, 'Marks record deleted');
});
