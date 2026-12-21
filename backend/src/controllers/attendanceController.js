import { Attendance } from '../models/Attendance.js';
import { Subject } from '../models/Subject.js';
import { Student } from '../models/Student.js';
import { Faculty } from '../models/Faculty.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendResponse } from '../utils/ApiResponse.js';
import { ApiError } from '../utils/ApiError.js';
import { getPagination, buildPaginationMeta } from '../utils/pagination.js';
import { normalizeUtcDate } from '../utils/academicHelpers.js';
import { streamAttendanceReportPdf } from '../services/pdfService.js';
import { createSystemNotification } from '../services/notificationService.js';

export const markBulkAttendance = asyncHandler(async (req, res) => {
  const { subject: subjectId, course: courseId, section, date, records } = req.body;

  const subjectDoc = await Subject.findById(subjectId);
  if (!subjectDoc) throw new ApiError(404, 'Subject not found');

  let facultyDoc = null;
  if (req.user.role === 'FACULTY') {
    facultyDoc = await Faculty.findOne({ user: req.user._id });
    if (!facultyDoc) throw new ApiError(403, 'Faculty profile not found');
    if (subjectDoc.faculty && String(subjectDoc.faculty) !== String(facultyDoc._id)) {
      throw new ApiError(403, 'You are not assigned to mark attendance for this subject');
    }
  }

  const normalizedDate = normalizeUtcDate(date);
  const studentIds = records.map((r) => r.student);

  // Prevent duplicate attendance submissions for the same student, subject & date
  const existingCount = await Attendance.countDocuments({
    student: { $in: studentIds },
    subject: subjectId,
    date: normalizedDate,
  });

  if (existingCount > 0) {
    throw new ApiError(
      409,
      'Duplicate attendance blocked: attendance for this subject and date has already been saved. Use Attendance Logs & Corrections to update records with an audit reason.'
    );
  }

  const docs = records.map((rec) => ({
    student: rec.student,
    subject: subjectId,
    course: courseId,
    department: subjectDoc.department,
    semester: subjectDoc.semester,
    section: section || 'A',
    faculty: facultyDoc?._id || subjectDoc.faculty || null,
    date: normalizedDate,
    status: rec.status,
    remarks: rec.remarks || '',
    markedBy: req.user._id,
  }));

  await Attendance.insertMany(docs);

  const saved = await Attendance.find({
    subject: subjectId,
    date: normalizedDate,
  })
    .populate({
      path: 'student',
      select: 'studentId semester section',
      populate: { path: 'user', select: 'name email' },
    })
    .populate('subject', 'name code');

  const absentOrLateUserIds = saved
    .filter((r) => ['ABSENT', 'LATE'].includes(r.status) && r.student?.user?._id)
    .map((r) => r.student.user._id);

  if (absentOrLateUserIds.length > 0) {
    await createSystemNotification({
      title: `Attendance Alert: ${subjectDoc.code}`,
      message: `Your attendance for ${subjectDoc.code} — ${subjectDoc.name} on ${normalizedDate.toISOString().split('T')[0]} was marked as Absent/Late.`,
      category: 'ATTENDANCE',
      type: 'WARNING',
      targetRole: 'SPECIFIC',
      recipients: absentOrLateUserIds,
      createdBy: req.user._id,
      link: '/student/attendance',
    });
  }

  sendResponse(res, 201, 'Daily attendance saved successfully', saved);
});

export const getAttendance = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const { department, subject, course, semester, section, student, date, startDate, endDate, status, all } = req.query;

  const filter = {};
  if (department) filter.department = department;
  if (subject) filter.subject = subject;
  if (course) filter.course = course;
  if (semester) filter.semester = Number(semester);
  if (section) filter.section = section.toUpperCase();
  if (status) filter.status = status;

  if (req.user.role === 'STUDENT') {
    const stu = await Student.findOne({ user: req.user._id });
    if (!stu) throw new ApiError(404, 'Student profile not found');
    filter.student = stu._id;
  } else if (student) {
    filter.student = student;
  }

  if (req.user.role === 'FACULTY' && !subject) {
    const fac = await Faculty.findOne({ user: req.user._id });
    if (fac) {
      const assignedSubjects = await Subject.find({ faculty: fac._id }).select('_id');
      if (assignedSubjects.length > 0) {
        filter.subject = { $in: assignedSubjects.map((s) => s._id) };
      }
    }
  }

  if (date) {
    filter.date = normalizeUtcDate(date);
  } else if (startDate || endDate) {
    filter.date = {};
    if (startDate) filter.date.$gte = normalizeUtcDate(startDate);
    if (endDate) filter.date.$lte = normalizeUtcDate(endDate);
  }

  const query = Attendance.find(filter)
    .populate({
      path: 'student',
      select: 'studentId semester section',
      populate: { path: 'user', select: 'name email' },
    })
    .populate('subject', 'name code semester')
    .populate('course', 'name code')
    .populate('department', 'name code')
    .populate('auditLogs.correctedBy', 'name role')
    .sort({ date: -1, createdAt: -1 });

  if (all === 'true') {
    const items = await query;
    return sendResponse(res, 200, 'Attendance records fetched', items);
  }

  const [records, total] = await Promise.all([
    query.skip(skip).limit(limit),
    Attendance.countDocuments(filter),
  ]);

  sendResponse(res, 200, 'Attendance records fetched', records, buildPaginationMeta(total, page, limit));
});

export const getAttendanceSummary = asyncHandler(async (req, res) => {
  let targetStudentId = req.query.student;

  if (req.user.role === 'STUDENT') {
    const stu = await Student.findOne({ user: req.user._id });
    if (!stu) throw new ApiError(404, 'Student profile not found');
    targetStudentId = stu._id;
  }

  if (!targetStudentId) {
    throw new ApiError(400, 'Student ID is required for attendance summary');
  }

  const records = await Attendance.find({ student: targetStudentId }).populate('subject', 'name code credits');

  const totalClasses = records.length;
  const presentCount = records.filter((r) => r.status === 'PRESENT').length;
  const lateCount = records.filter((r) => r.status === 'LATE').length;
  const excusedCount = records.filter((r) => r.status === 'EXCUSED').length;
  const absentCount = records.filter((r) => r.status === 'ABSENT').length;
  const attended = presentCount + lateCount;
  const overallPercentage = totalClasses > 0 ? Number(((attended / totalClasses) * 100).toFixed(1)) : 0;

  const subjectMap = new Map();
  for (const r of records) {
    if (!r.subject) continue;
    const key = String(r.subject._id);
    if (!subjectMap.has(key)) {
      subjectMap.set(key, {
        subjectId: key,
        subjectName: r.subject.name,
        subjectCode: r.subject.code,
        total: 0,
        present: 0,
        absent: 0,
        late: 0,
        excused: 0,
      });
    }
    const entry = subjectMap.get(key);
    entry.total += 1;
    if (r.status === 'PRESENT') entry.present += 1;
    else if (r.status === 'LATE') entry.late += 1;
    else if (r.status === 'EXCUSED') entry.excused += 1;
    else entry.absent += 1;
  }

  const bySubject = Array.from(subjectMap.values()).map((s) => ({
    ...s,
    percentage: s.total > 0 ? Number((((s.present + s.late) / s.total) * 100).toFixed(1)) : 0,
  }));

  sendResponse(res, 200, 'Attendance summary fetched', {
    overall: {
      totalClasses,
      presentCount,
      lateCount,
      excusedCount,
      absentCount,
      overallPercentage,
    },
    bySubject,
  });
});

export const updateAttendanceRecord = asyncHandler(async (req, res) => {
  const record = await Attendance.findById(req.params.id).populate('subject');
  if (!record) throw new ApiError(404, 'Attendance record not found');

  if (req.user.role === 'FACULTY') {
    const fac = await Faculty.findOne({ user: req.user._id });
    if (!fac || (record.subject?.faculty && String(record.subject.faculty) !== String(fac._id))) {
      throw new ApiError(403, 'You are not assigned to correct attendance for this subject');
    }
  }

  record.auditLogs.push({
    previousStatus: record.status,
    newStatus: req.body.status,
    previousRemarks: record.remarks || '',
    newRemarks: req.body.remarks ?? record.remarks ?? '',
    reason: req.body.reason,
    correctedBy: req.user._id,
    correctedAt: new Date(),
  });

  record.status = req.body.status;
  if (req.body.remarks !== undefined) record.remarks = req.body.remarks;
  record.markedBy = req.user._id;
  await record.save();

  const populated = await Attendance.findById(record._id)
    .populate({
      path: 'student',
      select: 'studentId semester section',
      populate: { path: 'user', select: 'name email' },
    })
    .populate('subject', 'name code semester')
    .populate('auditLogs.correctedBy', 'name role');

  if (populated.student?.user?._id) {
    await createSystemNotification({
      title: `Attendance Updated: ${populated.subject?.code || 'Subject'}`,
      message: `Your attendance on ${new Date(populated.date).toISOString().split('T')[0]} was updated to ${populated.status} (${req.body.reason}).`,
      category: 'ATTENDANCE',
      type: 'INFO',
      targetRole: 'SPECIFIC',
      recipients: [populated.student.user._id],
      createdBy: req.user._id,
      link: '/student/attendance',
      sendEmail: true,
      senderName: req.user.name,
    });
  }

  sendResponse(res, 200, 'Attendance corrected with audit log', populated);
});

const buildClassReportQuery = async (req) => {
  const { period = 'semester', date, month, department, course, semester, section, subject, startDate, endDate } = req.query;
  const match = {};

  if (department) match.department = department;
  if (course) match.course = course;
  if (semester) match.semester = Number(semester);
  if (section) match.section = section.toUpperCase();

  if (subject) {
    match.subject = subject;
  } else if (req.user.role === 'FACULTY') {
    const fac = await Faculty.findOne({ user: req.user._id });
    if (fac) {
      const assigned = await Subject.find({ faculty: fac._id }).select('_id');
      if (assigned.length > 0) match.subject = { $in: assigned.map((s) => s._id) };
    }
  }

  let periodLabel = 'Semester Report';
  if (period === 'daily') {
    const target = date ? normalizeUtcDate(date) : normalizeUtcDate(new Date());
    match.date = target;
    periodLabel = `Daily Report (${target.toISOString().split('T')[0]})`;
  } else if (period === 'monthly') {
    const targetMonth = month || new Date().toISOString().slice(0, 7);
    const [yr, mo] = targetMonth.split('-').map(Number);
    const from = new Date(Date.UTC(yr, mo - 1, 1));
    const to = new Date(Date.UTC(yr, mo, 0, 23, 59, 59, 999));
    match.date = { $gte: from, $lte: to };
    periodLabel = `Monthly Report (${targetMonth})`;
  } else if (startDate || endDate) {
    match.date = {};
    if (startDate) match.date.$gte = normalizeUtcDate(startDate);
    if (endDate) match.date.$lte = normalizeUtcDate(endDate);
  }

  const records = await Attendance.find(match)
    .populate({
      path: 'student',
      select: 'studentId semester section',
      populate: { path: 'user', select: 'name email' },
    })
    .populate('subject', 'name code');

  const studentMap = new Map();
  for (const r of records) {
    if (!r.student) continue;
    const key = String(r.student._id);
    if (!studentMap.has(key)) {
      studentMap.set(key, {
        studentId: r.student.studentId,
        name: r.student.user?.name || 'Student',
        email: r.student.user?.email || '',
        semester: r.student.semester,
        section: r.student.section || 'A',
        total: 0,
        present: 0,
        late: 0,
        excused: 0,
        absent: 0,
      });
    }
    const entry = studentMap.get(key);
    entry.total += 1;
    if (r.status === 'PRESENT') entry.present += 1;
    else if (r.status === 'LATE') entry.late += 1;
    else if (r.status === 'EXCUSED') entry.excused += 1;
    else entry.absent += 1;
  }

  const rows = Array.from(studentMap.values())
    .map((item) => ({
      ...item,
      percentage: item.total > 0 ? Number((((item.present + item.late) / item.total) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => a.percentage - b.percentage);

  return { period, periodLabel, rows };
};

export const getClassAttendanceReport = asyncHandler(async (req, res) => {
  const result = await buildClassReportQuery(req);
  sendResponse(res, 200, 'Class attendance report fetched', result.rows, {
    period: result.period,
    periodLabel: result.periodLabel,
  });
});

export const getClassAttendanceReportPdf = asyncHandler(async (req, res) => {
  const result = await buildClassReportQuery(req);
  streamAttendanceReportPdf(
    {
      title: 'EduManage — Attendance Report',
      periodLabel: result.periodLabel,
      rows: result.rows,
    },
    res
  );
});

export const deleteAttendance = asyncHandler(async (req, res) => {
  const record = await Attendance.findByIdAndDelete(req.params.id);
  if (!record) throw new ApiError(404, 'Attendance record not found');
  sendResponse(res, 200, 'Attendance record deleted');
});
