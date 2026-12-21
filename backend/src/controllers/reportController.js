import { Student } from '../models/Student.js';
import { Faculty } from '../models/Faculty.js';
import { Department } from '../models/Department.js';
import { Course } from '../models/Course.js';
import { Subject } from '../models/Subject.js';
import { Attendance } from '../models/Attendance.js';
import { Examination } from '../models/Examination.js';
import { Marks } from '../models/Marks.js';
import { Fee } from '../models/Fee.js';
import { Assignment } from '../models/Assignment.js';
import { Submission } from '../models/Submission.js';
import { getOrCreateDefaultGradingRule } from './examinationController.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiError } from '../utils/ApiError.js';
import {
  streamTabularReportPdf,
  streamAttendanceReportPdf,
} from '../services/pdfService.js';

const getAuthorizedStudent = async (req) => {
  const student = await Student.findOne({ user: req.user._id })
    .populate('user', 'name email')
    .populate('department', 'name code')
    .populate('course', 'name code');
  if (!student) throw new ApiError(404, 'Student profile not found');

  if (req.query.studentId && req.query.studentId !== 'me' && String(req.query.studentId) !== String(student._id)) {
    throw new ApiError(403, 'Students can only download their own reports');
  }
  return student;
};

const resolveAuthorizedFacultySubjects = async (reqUser, requestedSubjectId = '') => {
  if (reqUser.role === 'ADMIN') {
    const filter = requestedSubjectId ? { _id: requestedSubjectId } : {};
    return { faculty: null, subjects: await Subject.find(filter).select('name code course semester') };
  }

  const faculty = await Faculty.findOne({ user: reqUser._id }).populate('user', 'name email').populate('department', 'name code');
  if (!faculty) throw new ApiError(403, 'Faculty profile not found');

  const assigned = await Subject.find({ faculty: faculty._id }).select('name code course semester');
  if (requestedSubjectId) {
    const owns = assigned.some((s) => String(s._id) === String(requestedSubjectId));
    if (!owns) {
      throw new ApiError(403, 'You can only generate reports for your assigned subjects/classes');
    }
    return {
      faculty,
      subjects: assigned.filter((s) => String(s._id) === String(requestedSubjectId)),
    };
  }
  return { faculty, subjects: assigned };
};

// ==================== ADMIN PDF REPORTS ====================

export const downloadAdminStudentsPdf = asyncHandler(async (req, res) => {
  const { department, course, semester, status } = req.query;
  const filter = {};
  if (department) filter.department = department;
  if (course) filter.course = course;
  if (semester) filter.semester = Number(semester);
  if (status) filter.status = status;

  const students = await Student.find(filter)
    .populate('user', 'name email')
    .populate('department', 'name code')
    .populate('course', 'name code')
    .sort({ studentId: 1 });

  const activeCount = students.filter((s) => s.status === 'ACTIVE').length;

  streamTabularReportPdf(
    {
      filename: 'edumanage-students-directory.pdf',
      layout: 'landscape',
      title: 'Complete Student Directory Report',
      subtitle: 'Institutional student roster fetched live from MongoDB',
      kpis: [
        { label: 'Total Students', value: students.length },
        { label: 'Active Students', value: activeCount },
        { label: 'Other Statuses', value: students.length - activeCount },
      ],
      columns: [
        { label: 'Student ID', key: 'studentId', width: 1.3, bold: true },
        { label: 'Full Name', accessor: (s) => s.user?.name || '—', width: 1.8 },
        { label: 'Email', accessor: (s) => s.user?.email || '—', width: 2.1 },
        { label: 'Department', accessor: (s) => s.department?.code || '—', width: 1 },
        { label: 'Course', accessor: (s) => s.course?.code || '—', width: 1.1 },
        { label: 'Sem / Sec', accessor: (s) => `Sem ${s.semester} (${s.section || 'A'})`, width: 1 },
        { label: 'Status', key: 'status', width: 0.9 },
      ],
      rows: students,
      emptyMessage: 'No student records match the selected filters.',
    },
    res
  );
});

export const downloadAdminFacultyPdf = asyncHandler(async (req, res) => {
  const { department, status } = req.query;
  const filter = {};
  if (department) filter.department = department;
  if (status) filter.status = status;

  const faculty = await Faculty.find(filter)
    .populate('user', 'name email')
    .populate('department', 'name code')
    .populate('assignedSubjects', 'code')
    .sort({ employeeId: 1 });

  const activeCount = faculty.filter((f) => f.status === 'ACTIVE').length;

  streamTabularReportPdf(
    {
      filename: 'edumanage-faculty-directory.pdf',
      layout: 'landscape',
      title: 'Faculty Directory Report',
      subtitle: 'Teaching staff assignments and departmental roster',
      kpis: [
        { label: 'Total Faculty', value: faculty.length },
        { label: 'Active Faculty', value: activeCount },
      ],
      columns: [
        { label: 'Employee ID', key: 'employeeId', width: 1.2, bold: true },
        { label: 'Name', accessor: (f) => f.user?.name || '—', width: 1.8 },
        { label: 'Email', accessor: (f) => f.user?.email || '—', width: 2 },
        { label: 'Department', accessor: (f) => f.department?.code || '—', width: 1 },
        { label: 'Designation', key: 'designation', width: 1.6 },
        {
          label: 'Assigned Subjects',
          accessor: (f) =>
            f.assignedSubjects?.length ? f.assignedSubjects.map((s) => s.code).join(', ') : 'None',
          width: 1.8,
        },
        { label: 'Status', key: 'status', width: 0.9 },
      ],
      rows: faculty,
      emptyMessage: 'No faculty records match the selected filters.',
    },
    res
  );
});

export const downloadAdminDepartmentsPdf = asyncHandler(async (_req, res) => {
  const departments = await Department.find().populate('hod', 'name email').sort({ code: 1 });

  const enriched = await Promise.all(
    departments.map(async (dept) => {
      const [courses, subjects, students, faculty] = await Promise.all([
        Course.countDocuments({ department: dept._id }),
        Subject.countDocuments({ department: dept._id }),
        Student.countDocuments({ department: dept._id, status: 'ACTIVE' }),
        Faculty.countDocuments({ department: dept._id, status: 'ACTIVE' }),
      ]);
      return {
        code: dept.code,
        name: dept.name,
        hodName: dept.hod?.name || 'Unassigned',
        courses,
        subjects,
        students,
        faculty,
        status: dept.status,
      };
    })
  );

  streamTabularReportPdf(
    {
      filename: 'edumanage-department-report.pdf',
      title: 'Institutional Department Report',
      subtitle: 'Academic departments, heads of department, and capacity breakdown',
      kpis: [
        { label: 'Departments', value: enriched.length },
        { label: 'Total Students', value: enriched.reduce((a, d) => a + d.students, 0) },
        { label: 'Total Faculty', value: enriched.reduce((a, d) => a + d.faculty, 0) },
        { label: 'Total Courses', value: enriched.reduce((a, d) => a + d.courses, 0) },
      ],
      columns: [
        { label: 'Code', key: 'code', width: 0.9, bold: true },
        { label: 'Department Name', key: 'name', width: 2.2 },
        { label: 'HOD', key: 'hodName', width: 1.7 },
        { label: 'Courses', key: 'courses', width: 0.9, align: 'right' },
        { label: 'Subjects', key: 'subjects', width: 0.9, align: 'right' },
        { label: 'Students', key: 'students', width: 0.9, align: 'right' },
        { label: 'Faculty', key: 'faculty', width: 0.9, align: 'right' },
        { label: 'Status', key: 'status', width: 0.9 },
      ],
      rows: enriched,
    },
    res
  );
});

export const downloadAdminAttendancePdf = asyncHandler(async (req, res) => {
  const { department, course, semester, section, subject } = req.query;
  const match = {};
  if (department) match.department = department;
  if (course) match.course = course;
  if (semester) match.semester = Number(semester);
  if (section) match.section = String(section).toUpperCase();
  if (subject) match.subject = subject;

  const records = await Attendance.find(match).populate({
    path: 'student',
    select: 'studentId semester section',
    populate: { path: 'user', select: 'name' },
  });

  const map = new Map();
  for (const r of records) {
    if (!r.student) continue;
    const key = String(r.student._id);
    if (!map.has(key)) {
      map.set(key, {
        studentId: r.student.studentId,
        name: r.student.user?.name || 'Student',
        semester: r.student.semester,
        section: r.student.section || 'A',
        present: 0,
        late: 0,
        absent: 0,
        total: 0,
      });
    }
    const row = map.get(key);
    row.total += 1;
    if (r.status === 'PRESENT') row.present += 1;
    else if (r.status === 'LATE') row.late += 1;
    else if (r.status === 'ABSENT') row.absent += 1;
  }

  const rows = Array.from(map.values())
    .map((r) => ({
      ...r,
      percentage: r.total > 0 ? Number((((r.present + r.late) / r.total) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => a.percentage - b.percentage);

  streamAttendanceReportPdf(
    {
      title: 'Institutional Attendance Report',
      periodLabel: 'Institution-Wide Attendance Summary',
      rows,
    },
    res
  );
});

export const downloadAdminFeeCollectionPdf = asyncHandler(async (req, res) => {
  const { status, feeType, semester } = req.query;
  const filter = {};
  if (status) filter.status = status;
  if (feeType) filter.feeType = feeType;
  if (semester) filter.semester = Number(semester);

  const fees = await Fee.find(filter)
    .populate({
      path: 'student',
      select: 'studentId semester',
      populate: { path: 'user', select: 'name' },
    })
    .sort({ createdAt: -1 });

  const totalBilled = fees.reduce((a, f) => a + Number(f.amount || 0), 0);
  const totalCollected = fees.reduce((a, f) => a + Number(f.paidAmount || 0), 0);
  const totalPending = Math.max(0, totalBilled - totalCollected);

  streamTabularReportPdf(
    {
      filename: 'edumanage-fee-collection-report.pdf',
      layout: 'landscape',
      title: 'Fee Collection & Financial Ledger Report',
      subtitle: 'Institutional student fee billing, collections, and pending balances',
      kpis: [
        { label: 'Total Invoices', value: fees.length },
        { label: 'Total Billed', value: `$${totalBilled.toFixed(2)}` },
        { label: 'Total Collected', value: `$${totalCollected.toFixed(2)}` },
        { label: 'Pending Balance', value: `$${totalPending.toFixed(2)}` },
      ],
      columns: [
        { label: 'Invoice #', key: 'invoiceNumber', width: 1.4, bold: true },
        { label: 'Student ID', accessor: (f) => f.student?.studentId || '—', width: 1.2 },
        { label: 'Student Name', accessor: (f) => f.student?.user?.name || '—', width: 1.8 },
        { label: 'Category', key: 'feeType', width: 1 },
        { label: 'Sem', key: 'semester', width: 0.6, align: 'right' },
        { label: 'Billed', accessor: (f) => `$${Number(f.amount).toFixed(2)}`, width: 1, align: 'right' },
        { label: 'Paid', accessor: (f) => `$${Number(f.paidAmount).toFixed(2)}`, width: 1, align: 'right' },
        {
          label: 'Balance',
          accessor: (f) => `$${Math.max(0, Number(f.amount) - Number(f.paidAmount)).toFixed(2)}`,
          width: 1,
          align: 'right',
        },
        { label: 'Status', key: 'status', width: 1 },
      ],
      rows: fees,
      emptyMessage: 'No fee invoices recorded yet.',
    },
    res
  );
});

export const downloadAdminEnrollmentPdf = asyncHandler(async (_req, res) => {
  const grouped = await Student.aggregate([
    {
      $group: {
        _id: { department: '$department', course: '$course', semester: '$semester' },
        totalEnrolled: { $sum: 1 },
        activeCount: { $sum: { $cond: [{ $eq: ['$status', 'ACTIVE'] }, 1, 0] } },
        sections: { $addToSet: '$section' },
      },
    },
    {
      $lookup: { from: 'departments', localField: '_id.department', foreignField: '_id', as: 'dept' },
    },
    {
      $lookup: { from: 'courses', localField: '_id.course', foreignField: '_id', as: 'course' },
    },
    { $unwind: { path: '$dept', preserveNullAndEmptyArrays: true } },
    { $unwind: { path: '$course', preserveNullAndEmptyArrays: true } },
    {
      $project: {
        _id: 0,
        departmentCode: '$dept.code',
        departmentName: '$dept.name',
        courseCode: '$course.code',
        courseName: '$course.name',
        semester: '$_id.semester',
        totalEnrolled: 1,
        activeCount: 1,
        sections: 1,
      },
    },
    { $sort: { departmentCode: 1, courseCode: 1, semester: 1 } },
  ]);

  const totalEnrolled = grouped.reduce((a, g) => a + g.totalEnrolled, 0);
  const totalActive = grouped.reduce((a, g) => a + g.activeCount, 0);

  streamTabularReportPdf(
    {
      filename: 'edumanage-enrollment-report.pdf',
      title: 'Course & Semester Enrollment Report',
      subtitle: 'Active student intake grouped by department, course, and semester',
      kpis: [
        { label: 'Cohorts', value: grouped.length },
        { label: 'Total Enrolled', value: totalEnrolled },
        { label: 'Active Students', value: totalActive },
      ],
      columns: [
        { label: 'Dept', key: 'departmentCode', width: 0.9, bold: true },
        { label: 'Course', accessor: (g) => `${g.courseCode || ''} - ${g.courseName || ''}`, width: 2.5 },
        { label: 'Semester', accessor: (g) => `Sem ${g.semester}`, width: 0.9 },
        { label: 'Sections', accessor: (g) => (g.sections || ['A']).sort().join(', '), width: 1.1 },
        { label: 'Total Enrolled', key: 'totalEnrolled', width: 1.1, align: 'right', bold: true },
        { label: 'Active', key: 'activeCount', width: 0.9, align: 'right' },
      ],
      rows: grouped,
      emptyMessage: 'No student enrollment records found.',
    },
    res
  );
});

// ==================== FACULTY PDF REPORTS ====================

export const downloadFacultyAttendancePdf = asyncHandler(async (req, res) => {
  const { faculty, subjects } = await resolveAuthorizedFacultySubjects(req.user, req.query.subjectId);
  const subjectIds = subjects.map((s) => s._id);

  const records =
    subjectIds.length > 0
      ? await Attendance.find({ subject: { $in: subjectIds } }).populate({
          path: 'student',
          select: 'studentId semester section',
          populate: { path: 'user', select: 'name' },
        })
      : [];

  const map = new Map();
  for (const r of records) {
    if (!r.student) continue;
    const key = String(r.student._id);
    if (!map.has(key)) {
      map.set(key, {
        studentId: r.student.studentId,
        name: r.student.user?.name || 'Student',
        semester: r.student.semester,
        section: r.student.section || 'A',
        present: 0,
        late: 0,
        absent: 0,
        total: 0,
      });
    }
    const row = map.get(key);
    row.total += 1;
    if (r.status === 'PRESENT') row.present += 1;
    else if (r.status === 'LATE') row.late += 1;
    else if (r.status === 'ABSENT') row.absent += 1;
  }

  const rows = Array.from(map.values())
    .map((r) => ({
      ...r,
      percentage: r.total > 0 ? Number((((r.present + r.late) / r.total) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => a.percentage - b.percentage);

  const label =
    subjects.length === 1
      ? `${subjects[0].code} — ${subjects[0].name}`
      : `Assigned Classes (${faculty?.user?.name || 'Faculty'})`;

  streamAttendanceReportPdf(
    {
      title: 'Class Attendance Report',
      periodLabel: label,
      rows,
    },
    res
  );
});

export const downloadFacultyPerformancePdf = asyncHandler(async (req, res) => {
  const { faculty, subjects } = await resolveAuthorizedFacultySubjects(req.user, req.query.subjectId);
  const subjectIds = subjects.map((s) => s._id);

  const marks =
    subjectIds.length > 0
      ? await Marks.find({ subject: { $in: subjectIds } })
          .populate({
            path: 'student',
            select: 'studentId semester section',
            populate: { path: 'user', select: 'name' },
          })
          .populate('subject', 'code name')
          .populate('examination', 'title examType')
          .sort({ percentage: -1 })
      : [];

  const passCount = marks.filter((m) => m.status === 'PASS').length;
  const avgPct =
    marks.length > 0
      ? `${(marks.reduce((a, m) => a + m.percentage, 0) / marks.length).toFixed(1)}%`
      : '0%';

  streamTabularReportPdf(
    {
      filename: 'edumanage-subject-performance-report.pdf',
      layout: 'landscape',
      title: 'Subject-Wise Student Performance Report',
      subtitle:
        subjects.length === 1
          ? `${subjects[0].code} — ${subjects[0].name}`
          : `Assigned Subjects (${faculty?.user?.name || 'All Faculty'})`,
      infoItems: faculty
        ? [
            { label: 'Faculty', value: faculty.user?.name || 'Faculty' },
            { label: 'Employee ID', value: faculty.employeeId },
            { label: 'Department', value: faculty.department?.code || '—' },
            { label: 'Subjects Scope', value: subjects.map((s) => s.code).join(', ') || 'None' },
          ]
        : [],
      kpis: [
        { label: 'Graded Entries', value: marks.length },
        { label: 'Average Score', value: avgPct },
        { label: 'Pass Rate', value: marks.length ? `${((passCount / marks.length) * 100).toFixed(1)}%` : '0%' },
      ],
      columns: [
        { label: 'Student ID', accessor: (m) => m.student?.studentId || '—', width: 1.3, bold: true },
        { label: 'Student Name', accessor: (m) => m.student?.user?.name || '—', width: 1.8 },
        { label: 'Subject', accessor: (m) => `${m.subject?.code || ''} - ${m.subject?.name || ''}`, width: 2 },
        { label: 'Examination', accessor: (m) => m.examination?.title || '—', width: 1.8 },
        { label: 'Score', accessor: (m) => `${m.marksObtained}/${m.maxMarks}`, width: 0.9, align: 'right' },
        { label: '%', accessor: (m) => `${m.percentage}%`, width: 0.8, align: 'right' },
        { label: 'Grade', key: 'grade', width: 0.7, align: 'right', bold: true },
        { label: 'Status', key: 'status', width: 0.8 },
      ],
      rows: marks,
      emptyMessage: 'No graded examination marks found for your assigned subjects.',
    },
    res
  );
});

export const downloadFacultyAssignmentGradingPdf = asyncHandler(async (req, res) => {
  const { assignmentId } = req.query;
  let faculty = null;
  const assignFilter = {};

  if (req.user.role === 'FACULTY') {
    faculty = await Faculty.findOne({ user: req.user._id }).populate('user', 'name');
    if (!faculty) throw new ApiError(403, 'Faculty profile not found');
    assignFilter.facultyId = faculty._id;
  }

  if (assignmentId) {
    const requested = await Assignment.findById(assignmentId);
    if (!requested) throw new ApiError(404, 'Assignment not found');
    if (faculty && String(requested.facultyId) !== String(faculty._id)) {
      throw new ApiError(403, 'You can only download grading reports for your own assignments');
    }
    assignFilter._id = assignmentId;
  }

  const assignments = await Assignment.find(assignFilter).populate('subjectId', 'code name');
  const assignmentIds = assignments.map((a) => a._id);

  const submissions =
    assignmentIds.length > 0
      ? await Submission.find({ assignmentId: { $in: assignmentIds } })
          .populate({
            path: 'studentId',
            select: 'studentId semester section',
            populate: { path: 'user', select: 'name' },
          })
          .populate({
            path: 'assignmentId',
            select: 'title maxMarks subjectId',
            populate: { path: 'subjectId', select: 'code' },
          })
          .sort({ submittedAt: -1 })
      : [];

  const gradedCount = submissions.filter((s) => s.status === 'GRADED').length;

  streamTabularReportPdf(
    {
      filename: 'edumanage-assignment-grading-report.pdf',
      layout: 'landscape',
      title: 'Assignment Grading Report',
      subtitle:
        assignments.length === 1
          ? `${assignments[0].subjectId?.code || ''} — ${assignments[0].title}`
          : `Coursework Submissions & Grading Summary (${faculty?.user?.name || 'All'})`,
      kpis: [
        { label: 'Assignments', value: assignments.length },
        { label: 'Submissions', value: submissions.length },
        { label: 'Graded', value: gradedCount },
        { label: 'Pending Review', value: submissions.length - gradedCount },
      ],
      columns: [
        { label: 'Student ID', accessor: (s) => s.studentId?.studentId || '—', width: 1.2, bold: true },
        { label: 'Student Name', accessor: (s) => s.studentId?.user?.name || '—', width: 1.7 },
        {
          label: 'Assignment',
          accessor: (s) => `${s.assignmentId?.subjectId?.code || ''} ${s.assignmentId?.title || ''}`,
          width: 2.1,
        },
        { label: 'Submitted', accessor: (s) => new Date(s.submittedAt).toLocaleDateString('en-US'), width: 1 },
        { label: 'Status', key: 'status', width: 0.9 },
        {
          label: 'Marks',
          accessor: (s) =>
            s.marks !== null && s.marks !== undefined
              ? `${s.marks} / ${s.assignmentId?.maxMarks || 100}`
              : 'Pending',
          width: 1,
          align: 'right',
          bold: true,
        },
        { label: 'Feedback', accessor: (s) => s.feedback || '—', width: 2.1 },
      ],
      rows: submissions,
      emptyMessage: 'No student submissions recorded for the selected assignment(s).',
    },
    res
  );
});

// ==================== STUDENT PDF REPORTS (SELF-ONLY) ====================

export const downloadStudentAcademicPdf = asyncHandler(async (req, res) => {
  const student = await getAuthorizedStudent(req);
  const [publishedExams, attendanceRecords, gradingRule] = await Promise.all([
    Examination.find({ status: 'PUBLISHED' }).select('_id'),
    Attendance.find({ student: student._id }),
    getOrCreateDefaultGradingRule(),
  ]);

  const marksRecords = await Marks.find({
    student: student._id,
    examination: { $in: publishedExams.map((e) => e._id) },
  })
    .populate('subject', 'code name credits')
    .populate('examination', 'title examType date')
    .sort({ createdAt: -1 });

  const tierMap = new Map(gradingRule.tiers.map((t) => [t.grade, t.gradePoint]));
  const totalExams = marksRecords.length;
  const passCount = marksRecords.filter((m) => m.status === 'PASS').length;
  const avgPct = totalExams > 0 ? (marksRecords.reduce((a, m) => a + m.percentage, 0) / totalExams).toFixed(1) : '0';
  const gpa =
    totalExams > 0
      ? (marksRecords.reduce((a, m) => a + (tierMap.get(m.grade) ?? 0), 0) / totalExams).toFixed(2)
      : '0.00';

  const attTotal = attendanceRecords.length;
  const attPresent = attendanceRecords.filter((a) => ['PRESENT', 'LATE'].includes(a.status)).length;
  const attPct = attTotal > 0 ? ((attPresent / attTotal) * 100).toFixed(1) : '0';

  streamTabularReportPdf(
    {
      filename: `personal-academic-report-${student.studentId}.pdf`,
      title: 'Personal Academic Report',
      subtitle: `${student.user?.name} (${student.studentId})`,
      infoItems: [
        { label: 'Student Name', value: student.user?.name || '—' },
        { label: 'Student ID', value: student.studentId },
        { label: 'Department', value: student.department?.name || '—' },
        { label: 'Course', value: student.course?.name || '—' },
        { label: 'Semester / Section', value: `Semester ${student.semester} • Sec ${student.section || 'A'}` },
        { label: 'Academic Year', value: '2026–2027' },
      ],
      kpis: [
        { label: 'Cumulative GPA', value: `${gpa} / 10` },
        { label: 'Average Score', value: `${avgPct}%` },
        { label: 'Pass Rate', value: totalExams > 0 ? `${((passCount / totalExams) * 100).toFixed(1)}%` : '0%' },
        { label: 'Attendance Rate', value: `${attPct}%` },
      ],
      columns: [
        { label: 'Subject', accessor: (m) => `${m.subject?.code || ''} - ${m.subject?.name || ''}`, width: 2.3, bold: true },
        { label: 'Examination', accessor: (m) => m.examination?.title || '—', width: 2 },
        { label: 'Score', accessor: (m) => `${m.marksObtained}/${m.maxMarks}`, width: 1, align: 'right' },
        { label: '%', accessor: (m) => `${m.percentage}%`, width: 0.8, align: 'right' },
        { label: 'Grade', key: 'grade', width: 0.7, align: 'right', bold: true },
        { label: 'Result', key: 'status', width: 0.9 },
      ],
      rows: marksRecords,
      emptyMessage: 'No published academic evaluations available yet.',
    },
    res
  );
});

export const downloadStudentAttendancePdf = asyncHandler(async (req, res) => {
  const student = await getAuthorizedStudent(req);
  const records = await Attendance.find({ student: student._id })
    .populate('subject', 'code name')
    .sort({ date: -1 });

  const total = records.length;
  const present = records.filter((r) => r.status === 'PRESENT').length;
  const late = records.filter((r) => r.status === 'LATE').length;
  const absent = records.filter((r) => r.status === 'ABSENT').length;
  const pct = total > 0 ? (((present + late) / total) * 100).toFixed(1) : '0';

  const subMap = new Map();
  for (const r of records) {
    const code = r.subject?.code || 'SUB';
    if (!subMap.has(code)) {
      subMap.set(code, { code, name: r.subject?.name || 'Subject', present: 0, late: 0, absent: 0, total: 0 });
    }
    const item = subMap.get(code);
    item.total += 1;
    if (r.status === 'PRESENT') item.present += 1;
    else if (r.status === 'LATE') item.late += 1;
    else if (r.status === 'ABSENT') item.absent += 1;
  }

  const subjectRows = Array.from(subMap.values()).map((s) => ({
    ...s,
    percentage: s.total > 0 ? Number((((s.present + s.late) / s.total) * 100).toFixed(1)) : 0,
  }));

  streamTabularReportPdf(
    {
      filename: `attendance-report-${student.studentId}.pdf`,
      title: 'Personal Attendance Report',
      subtitle: `${student.user?.name} (${student.studentId}) — Subject-Wise Summary`,
      infoItems: [
        { label: 'Student Name', value: student.user?.name || '—' },
        { label: 'Student ID', value: student.studentId },
        { label: 'Course', value: student.course?.name || '—' },
        { label: 'Semester / Section', value: `Semester ${student.semester} • Sec ${student.section || 'A'}` },
      ],
      kpis: [
        { label: 'Overall Rate', value: `${pct}%` },
        { label: 'Present Sessions', value: present },
        { label: 'Late Sessions', value: late },
        { label: 'Absent Sessions', value: absent },
      ],
      columns: [
        { label: 'Subject Code', key: 'code', width: 1.2, bold: true },
        { label: 'Subject Name', key: 'name', width: 2.5 },
        { label: 'Present', key: 'present', width: 0.9, align: 'right' },
        { label: 'Late', key: 'late', width: 0.8, align: 'right' },
        { label: 'Absent', key: 'absent', width: 0.9, align: 'right' },
        { label: 'Total', key: 'total', width: 0.8, align: 'right' },
        { label: 'Attendance %', accessor: (s) => `${s.percentage}%`, width: 1.1, align: 'right', bold: true },
      ],
      rows: subjectRows,
      emptyMessage: 'No attendance records logged yet.',
    },
    res
  );
});

export const downloadStudentMarksheetPdf = asyncHandler(async (req, res) => {
  const student = await getAuthorizedStudent(req);
  const [publishedExams, gradingRule] = await Promise.all([
    Examination.find({ status: 'PUBLISHED' }).select('_id'),
    getOrCreateDefaultGradingRule(),
  ]);

  const marks = await Marks.find({
    student: student._id,
    examination: { $in: publishedExams.map((e) => e._id) },
  })
    .populate('subject', 'code name credits')
    .populate('examination', 'title examType date maxMarks passingMarks')
    .sort({ createdAt: -1 });

  const tierMap = new Map(gradingRule.tiers.map((t) => [t.grade, t.gradePoint]));
  const gpa =
    marks.length > 0
      ? (marks.reduce((a, m) => a + (tierMap.get(m.grade) ?? 0), 0) / marks.length).toFixed(2)
      : '0.00';
  const passedCount = marks.filter((m) => m.status === 'PASS').length;

  streamTabularReportPdf(
    {
      filename: `examination-marksheet-${student.studentId}.pdf`,
      layout: 'landscape',
      title: 'Official Examination Marksheet',
      subtitle: 'Statement of Published Marks & Grades',
      infoItems: [
        { label: 'Candidate Name', value: student.user?.name || '—' },
        { label: 'Registration / Student ID', value: student.studentId },
        { label: 'Roll Number', value: student.rollNumber || '—' },
        { label: 'Department', value: student.department?.name || '—' },
        { label: 'Program / Course', value: student.course?.name || '—' },
        { label: 'Semester / Section', value: `Semester ${student.semester} • Sec ${student.section || 'A'}` },
      ],
      kpis: [
        { label: 'Cumulative GPA', value: gpa },
        { label: 'Subjects Passed', value: `${passedCount} / ${marks.length}` },
        {
          label: 'Overall Result',
          value: marks.length > 0 && passedCount === marks.length ? 'PASS' : marks.length === 0 ? 'PENDING' : 'PARTIAL',
        },
      ],
      columns: [
        { label: 'Code', accessor: (m) => m.subject?.code || '—', width: 1, bold: true },
        { label: 'Subject Title', accessor: (m) => m.subject?.name || '—', width: 2.1 },
        { label: 'Examination', accessor: (m) => `${m.examination?.title || ''} (${m.examination?.examType || ''})`, width: 2 },
        { label: 'Credits', accessor: (m) => m.subject?.credits ?? 4, width: 0.7, align: 'right' },
        { label: 'Max', accessor: (m) => m.maxMarks, width: 0.7, align: 'right' },
        { label: 'Obtained', accessor: (m) => m.marksObtained, width: 0.9, align: 'right', bold: true },
        { label: '%', accessor: (m) => `${m.percentage}%`, width: 0.8, align: 'right' },
        { label: 'Grade', key: 'grade', width: 0.7, align: 'right', bold: true },
        { label: 'Status', key: 'status', width: 0.9 },
      ],
      rows: marks,
      emptyMessage: 'No published examination results available yet.',
    },
    res
  );
});

export const downloadStudentFeeStatementPdf = asyncHandler(async (req, res) => {
  const student = await getAuthorizedStudent(req);
  const fees = await Fee.find({ student: student._id }).sort({ semester: 1, createdAt: -1 });

  const totalBilled = fees.reduce((a, f) => a + Number(f.amount || 0), 0);
  const totalPaid = fees.reduce((a, f) => a + Number(f.paidAmount || 0), 0);
  const totalDue = Math.max(0, totalBilled - totalPaid);

  streamTabularReportPdf(
    {
      filename: `fee-statement-${student.studentId}.pdf`,
      title: 'Personal Student Fee Statement',
      subtitle: `${student.user?.name} (${student.studentId}) — Fee Invoices & Payment Summary`,
      infoItems: [
        { label: 'Student Name', value: student.user?.name || '—' },
        { label: 'Student ID', value: student.studentId },
        { label: 'Department', value: student.department?.name || '—' },
        { label: 'Course', value: `${student.course?.name || '—'} (Sem ${student.semester})` },
      ],
      kpis: [
        { label: 'Total Billed', value: `$${totalBilled.toFixed(2)}` },
        { label: 'Total Paid', value: `$${totalPaid.toFixed(2)}` },
        { label: 'Outstanding Balance', value: `$${totalDue.toFixed(2)}` },
        { label: 'Invoices Count', value: fees.length },
      ],
      columns: [
        { label: 'Invoice #', key: 'invoiceNumber', width: 1.5, bold: true },
        { label: 'Category', key: 'feeType', width: 1 },
        { label: 'Sem', key: 'semester', width: 0.6, align: 'right' },
        { label: 'Due Date', accessor: (f) => new Date(f.dueDate).toLocaleDateString('en-US'), width: 1.1 },
        { label: 'Amount', accessor: (f) => `$${Number(f.amount).toFixed(2)}`, width: 1, align: 'right' },
        { label: 'Paid', accessor: (f) => `$${Number(f.paidAmount).toFixed(2)}`, width: 1, align: 'right' },
        {
          label: 'Balance',
          accessor: (f) => `$${Math.max(0, Number(f.amount) - Number(f.paidAmount)).toFixed(2)}`,
          width: 1,
          align: 'right',
        },
        { label: 'Status', key: 'status', width: 1 },
      ],
      rows: fees,
      emptyMessage: 'No fee invoices assigned to your account.',
    },
    res
  );
});
