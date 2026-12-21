import { Student } from '../models/Student.js';
import { Faculty } from '../models/Faculty.js';
import { Department } from '../models/Department.js';
import { Course } from '../models/Course.js';
import { Subject } from '../models/Subject.js';
import { Attendance } from '../models/Attendance.js';
import { Examination } from '../models/Examination.js';
import { Marks } from '../models/Marks.js';
import { Fee } from '../models/Fee.js';
import { Notification } from '../models/Notification.js';
import { Timetable } from '../models/Timetable.js';
import { Assignment } from '../models/Assignment.js';
import { Submission } from '../models/Submission.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendResponse } from '../utils/ApiResponse.js';
import { ApiError } from '../utils/ApiError.js';

export const getAdminDashboard = asyncHandler(async (_req, res) => {
  const [
    totalStudents,
    activeStudents,
    totalFaculty,
    activeFaculty,
    totalDepartments,
    totalCourses,
    totalSubjects,
    attendanceStats,
    attendanceDistribution,
    feeStats,
    departmentStats,
    attendanceByDate,
    recentStudents,
    upcomingExams,
    recentNotifications,
    recentFees,
  ] = await Promise.all([
    Student.countDocuments(),
    Student.countDocuments({ status: 'ACTIVE' }),
    Faculty.countDocuments(),
    Faculty.countDocuments({ status: 'ACTIVE' }),
    Department.countDocuments({ status: 'ACTIVE' }),
    Course.countDocuments({ status: 'ACTIVE' }),
    Subject.countDocuments({ status: 'ACTIVE' }),
    Attendance.aggregate([
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          present: {
            $sum: { $cond: [{ $in: ['$status', ['PRESENT', 'LATE']] }, 1, 0] },
          },
        },
      },
    ]),
    Attendance.aggregate([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
        },
      },
      {
        $project: {
          _id: 0,
          status: '$_id',
          count: 1,
        },
      },
    ]),
    Fee.aggregate([
      {
        $group: {
          _id: null,
          totalBilled: { $sum: '$amount' },
          totalCollected: { $sum: '$paidAmount' },
          paidCount: { $sum: { $cond: [{ $eq: ['$status', 'PAID'] }, 1, 0] } },
          pendingCount: { $sum: { $cond: [{ $ne: ['$status', 'PAID'] }, 1, 0] } },
        },
      },
    ]),
    Department.aggregate([
      { $match: { status: 'ACTIVE' } },
      {
        $lookup: {
          from: 'students',
          localField: '_id',
          foreignField: 'department',
          as: 'studentsList',
        },
      },
      {
        $lookup: {
          from: 'faculties',
          localField: '_id',
          foreignField: 'department',
          as: 'facultyList',
        },
      },
      {
        $lookup: {
          from: 'courses',
          localField: '_id',
          foreignField: 'department',
          as: 'coursesList',
        },
      },
      {
        $project: {
          _id: 0,
          name: '$code',
          fullName: '$name',
          students: { $size: '$studentsList' },
          faculty: { $size: '$facultyList' },
          courses: { $size: '$coursesList' },
        },
      },
      { $sort: { students: -1 } },
    ]),
    Attendance.aggregate([
      {
        $group: {
          _id: '$date',
          total: { $sum: 1 },
          present: {
            $sum: { $cond: [{ $in: ['$status', ['PRESENT', 'LATE']] }, 1, 0] },
          },
        },
      },
      { $sort: { _id: -1 } },
      { $limit: 10 },
      { $sort: { _id: 1 } },
    ]),
    Student.find()
      .populate('user', 'name email')
      .populate('department', 'code name')
      .populate('course', 'code name')
      .sort({ createdAt: -1 })
      .limit(5),
    Examination.find({ status: { $in: ['SCHEDULED', 'ONGOING'] } })
      .populate('subject', 'name code')
      .populate('course', 'code')
      .sort({ date: 1 })
      .limit(5),
    Notification.find().populate('createdBy', 'name').sort({ createdAt: -1 }).limit(5),
    Fee.find({ paidAmount: { $gt: 0 } })
      .populate({
        path: 'student',
        select: 'studentId',
        populate: { path: 'user', select: 'name' },
      })
      .sort({ updatedAt: -1 })
      .limit(4),
  ]);

  const att = attendanceStats[0] || { total: 0, present: 0 };
  const attendanceRate = att.total > 0 ? Number(((att.present / att.total) * 100).toFixed(1)) : 0;

  const fee = feeStats[0] || { totalBilled: 0, totalCollected: 0, paidCount: 0, pendingCount: 0 };
  const feePending = Math.max(0, fee.totalBilled - fee.totalCollected);
  const collectionRate =
    fee.totalBilled > 0 ? Number(((fee.totalCollected / fee.totalBilled) * 100).toFixed(1)) : 0;

  const attendanceTrend = attendanceByDate.map((item) => ({
    date: new Date(item._id).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    rate: item.total > 0 ? Number(((item.present / item.total) * 100).toFixed(1)) : 0,
    present: item.present,
    total: item.total,
  }));

  const [feeBreakdown, feeStatusSummary] = await Promise.all([
    Fee.aggregate([
      {
        $group: {
          _id: '$feeType',
          billed: { $sum: '$amount' },
          collected: { $sum: '$paidAmount' },
        },
      },
      {
        $project: {
          _id: 0,
          category: '$_id',
          billed: 1,
          collected: 1,
          pending: { $subtract: ['$billed', '$collected'] },
        },
      },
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
  ]);

  // Unified recent activities feed from live MongoDB collections
  const recentActivities = [
    ...recentStudents.slice(0, 3).map((s) => ({
      id: `stu-${s._id}`,
      type: 'ENROLLMENT',
      title: `New student enrolled: ${s.user?.name || 'Student'}`,
      detail: `${s.studentId} • ${s.course?.code || s.department?.code || ''}`,
      timestamp: s.createdAt,
    })),
    ...recentFees.map((f) => ({
      id: `fee-${f._id}`,
      type: 'PAYMENT',
      title: `Fee payment recorded (${f.invoiceNumber})`,
      detail: `${f.student?.user?.name || 'Student'} • Paid $${f.paidAmount} (${f.status})`,
      timestamp: f.updatedAt,
    })),
    ...recentNotifications.slice(0, 3).map((n) => ({
      id: `notif-${n._id}`,
      type: 'ANNOUNCEMENT',
      title: n.title,
      detail: `Target: ${n.targetRole} • ${n.type}`,
      timestamp: n.createdAt,
    })),
  ]
    .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
    .slice(0, 8);

  sendResponse(res, 200, 'Admin dashboard data fetched', {
    kpis: {
      totalStudents,
      activeStudents,
      totalFaculty,
      activeFaculty,
      totalDepartments,
      totalCourses,
      totalSubjects,
      attendanceRate,
      totalAttendanceRecords: att.total,
      totalBilled: fee.totalBilled,
      totalCollected: fee.totalCollected,
      feePending,
      collectionRate,
      paidInvoices: fee.paidCount,
      pendingInvoices: fee.pendingCount,
    },
    charts: {
      departmentEnrollment: departmentStats,
      attendanceTrend,
      attendanceDistribution,
      feeBreakdown,
      feeStatusSummary,
    },
    recentStudents,
    upcomingExams,
    recentNotifications,
    recentActivities,
  });
});

export const getFacultyDashboard = asyncHandler(async (req, res) => {
  const faculty = await Faculty.findOne({ user: req.user._id }).populate('department', 'name code');
  if (!faculty) throw new ApiError(404, 'Faculty profile not found');

  const assignedSubjects = await Subject.find({ faculty: faculty._id })
    .populate('course', 'name code')
    .populate('department', 'name code');

  const subjectIds = assignedSubjects.map((s) => s._id);
  const courseIds = [...new Set(assignedSubjects.map((s) => s.course?._id).filter(Boolean))];
  const dayNames = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
  const todayDay = dayNames[new Date().getDay()];

  const [
    assignedStudentsCount,
    attendanceStats,
    upcomingExams,
    recentMarks,
    facultyTimetable,
    pendingAssignments,
  ] = await Promise.all([
    courseIds.length > 0
      ? Student.countDocuments({ course: { $in: courseIds }, status: 'ACTIVE' })
      : Student.countDocuments({ department: faculty.department._id, status: 'ACTIVE' }),
    Attendance.aggregate([
      { $match: { subject: { $in: subjectIds } } },
      {
        $group: {
          _id: '$subject',
          total: { $sum: 1 },
          present: { $sum: { $cond: [{ $in: ['$status', ['PRESENT', 'LATE']] }, 1, 0] } },
        },
      },
    ]),
    Examination.find({ subject: { $in: subjectIds } })
      .populate('subject', 'name code')
      .populate('course', 'code')
      .sort({ date: 1 })
      .limit(6),
    Marks.find({ subject: { $in: subjectIds } })
      .populate({
        path: 'student',
        select: 'studentId',
        populate: { path: 'user', select: 'name' },
      })
      .populate('subject', 'code name')
      .populate('examination', 'title')
      .sort({ createdAt: -1 })
      .limit(8),
    Timetable.find({ facultyId: faculty._id, status: 'ACTIVE' })
      .populate('subjectId', 'name code')
      .populate('courseId', 'name code')
      .sort({ dayOfWeek: 1, startTime: 1 }),
    Assignment.find({ facultyId: faculty._id, status: 'PUBLISHED' })
      .populate('subjectId', 'name code')
      .sort({ dueDate: 1 })
      .limit(6),
  ]);

  const assignmentIds = pendingAssignments.map((a) => a._id);
  const recentSubmissions =
    assignmentIds.length > 0
      ? await Submission.find({ assignmentId: { $in: assignmentIds } })
          .populate('assignmentId', 'title maxMarks')
          .populate({
            path: 'studentId',
            select: 'studentId',
            populate: { path: 'user', select: 'name' },
          })
          .sort({ submittedAt: -1 })
          .limit(6)
      : [];

  const todayTimetable = facultyTimetable.filter((slot) => slot.dayOfWeek === todayDay);

  const subjectAttendanceChart = assignedSubjects.map((sub) => {
    const stat = attendanceStats.find((s) => String(s._id) === String(sub._id));
    const rate = stat && stat.total > 0 ? Number(((stat.present / stat.total) * 100).toFixed(1)) : 0;
    return {
      code: sub.code,
      name: sub.name,
      attendanceRate: rate,
      totalRecords: stat?.total || 0,
    };
  });

  sendResponse(res, 200, 'Faculty dashboard data fetched', {
    faculty,
    kpis: {
      assignedSubjectsCount: assignedSubjects.length,
      assignedStudentsCount,
      assignedClassesCount: courseIds.length,
      upcomingExamsCount: upcomingExams.filter((e) => e.status === 'SCHEDULED').length,
      pendingAssignmentsCount: pendingAssignments.length,
      averageAttendance:
        subjectAttendanceChart.length > 0
          ? Number(
              (
                subjectAttendanceChart.reduce((acc, s) => acc + s.attendanceRate, 0) /
                subjectAttendanceChart.length
              ).toFixed(1)
            )
          : 0,
    },
    assignedSubjects,
    subjectAttendanceChart,
    todayTimetable: todayTimetable.length > 0 ? todayTimetable : facultyTimetable.slice(0, 5),
    isTodaySchedule: todayTimetable.length > 0,
    todayDay,
    pendingAssignments,
    recentSubmissions,
    upcomingExams,
    recentMarks,
  });
});

export const getStudentDashboard = asyncHandler(async (req, res) => {
  const student = await Student.findOne({ user: req.user._id })
    .populate('department', 'name code')
    .populate('course', 'name code totalSemesters');

  if (!student) throw new ApiError(404, 'Student profile not found');

  const publishedExams = await Examination.find({ status: 'PUBLISHED' }).select('_id');
  const publishedExamIds = publishedExams.map((e) => e._id);

  const [
    attendanceRecords,
    marksRecords,
    feeRecords,
    subjects,
    upcomingTimetable,
    courseAssignments,
    studentSubmissions,
    recentNotifications,
  ] = await Promise.all([
    Attendance.find({ student: student._id }).populate('subject', 'name code'),
    Marks.find({ student: student._id, examination: { $in: publishedExamIds } })
      .populate('subject', 'name code')
      .populate('examination', 'title examType date maxMarks passingMarks status')
      .sort({ createdAt: -1 }),
    Fee.find({ student: student._id }).sort({ dueDate: 1 }),
    Subject.find({ course: student.course._id, semester: student.semester }).populate({
      path: 'faculty',
      select: 'designation',
      populate: { path: 'user', select: 'name' },
    }),
    Timetable.find({
      courseId: student.course._id,
      semester: student.semester,
      section: student.section || 'A',
      status: 'ACTIVE',
    })
      .populate('subjectId', 'name code')
      .populate({
        path: 'facultyId',
        select: 'designation',
        populate: { path: 'user', select: 'name' },
      })
      .sort({ dayOfWeek: 1, startTime: 1 })
      .limit(8),
    Assignment.find({
      courseId: student.course._id,
      semester: student.semester,
      status: 'PUBLISHED',
    })
      .populate('subjectId', 'name code')
      .sort({ dueDate: 1 })
      .limit(6),
    Submission.find({ studentId: student._id }).select('assignmentId status marks'),
    Notification.find({
      $or: [{ targetRole: 'ALL' }, { targetRole: 'STUDENT' }, { recipients: req.user._id }, { recipientId: req.user._id }],
    })
      .sort({ createdAt: -1 })
      .limit(5),
  ]);

  const submissionMap = new Map(studentSubmissions.map((s) => [String(s.assignmentId), s]));
  const assignmentDeadlines = courseAssignments.map((a) => {
    const sub = submissionMap.get(String(a._id));
    return {
      ...a.toObject(),
      submissionStatus: sub?.status || 'PENDING',
      marksAwarded: sub?.marks ?? null,
    };
  });

  const totalClasses = attendanceRecords.length;
  const attendedClasses = attendanceRecords.filter((a) => ['PRESENT', 'LATE'].includes(a.status)).length;
  const attendancePercentage =
    totalClasses > 0 ? Number(((attendedClasses / totalClasses) * 100).toFixed(1)) : 0;

  const subjectAttendanceMap = new Map();
  for (const rec of attendanceRecords) {
    if (!rec.subject) continue;
    const key = rec.subject.code;
    if (!subjectAttendanceMap.has(key)) {
      subjectAttendanceMap.set(key, { code: key, name: rec.subject.name, total: 0, attended: 0 });
    }
    const item = subjectAttendanceMap.get(key);
    item.total += 1;
    if (['PRESENT', 'LATE'].includes(rec.status)) item.attended += 1;
  }

  const subjectAttendance = Array.from(subjectAttendanceMap.values()).map((s) => ({
    ...s,
    percentage: s.total > 0 ? Number(((s.attended / s.total) * 100).toFixed(1)) : 0,
  }));

  const averageMarks =
    marksRecords.length > 0
      ? Number(
          (marksRecords.reduce((acc, m) => acc + m.percentage, 0) / marksRecords.length).toFixed(1)
        )
      : 0;

  const totalFees = feeRecords.reduce((acc, f) => acc + f.amount, 0);
  const paidFees = feeRecords.reduce((acc, f) => acc + f.paidAmount, 0);
  const pendingFees = Math.max(0, totalFees - paidFees);

  sendResponse(res, 200, 'Student dashboard data fetched', {
    student,
    kpis: {
      attendancePercentage,
      totalClasses,
      attendedClasses,
      averageMarks,
      examsTaken: marksRecords.length,
      totalFees,
      paidFees,
      pendingFees,
      currentSubjectsCount: subjects.length,
    },
    charts: {
      subjectAttendance,
      marksTrend: marksRecords
        .slice(0, 8)
        .reverse()
        .map((m) => ({
          exam: m.subject?.code || m.examination?.title || 'Exam',
          percentage: m.percentage,
          marks: m.marksObtained,
        })),
    },
    upcomingTimetable,
    assignmentDeadlines,
    recentNotifications,
    recentMarks: marksRecords.slice(0, 5),
    pendingFeeInvoices: feeRecords.filter((f) => f.status !== 'PAID'),
    subjects,
  });
});

export const getReports = asyncHandler(async (_req, res) => {
  const [departmentStats, examPerformance, feeSummaryByType, lowAttendanceStudents] = await Promise.all([
    Department.aggregate([
      {
        $lookup: {
          from: 'students',
          localField: '_id',
          foreignField: 'department',
          as: 'students',
        },
      },
      {
        $lookup: {
          from: 'faculties',
          localField: '_id',
          foreignField: 'department',
          as: 'faculty',
        },
      },
      {
        $lookup: {
          from: 'courses',
          localField: '_id',
          foreignField: 'department',
          as: 'courses',
        },
      },
      {
        $project: {
          name: 1,
          code: 1,
          studentCount: { $size: '$students' },
          facultyCount: { $size: '$faculty' },
          courseCount: { $size: '$courses' },
        },
      },
      { $sort: { studentCount: -1 } },
    ]),
    Marks.aggregate([
      {
        $group: {
          _id: '$subject',
          avgPercentage: { $avg: '$percentage' },
          passCount: { $sum: { $cond: [{ $eq: ['$status', 'PASS'] }, 1, 0] } },
          totalCount: { $sum: 1 },
        },
      },
      {
        $lookup: {
          from: 'subjects',
          localField: '_id',
          foreignField: '_id',
          as: 'subject',
        },
      },
      { $unwind: '$subject' },
      {
        $project: {
          _id: 0,
          code: '$subject.code',
          name: '$subject.name',
          avgPercentage: { $round: ['$avgPercentage', 1] },
          passRate: {
            $round: [{ $multiply: [{ $divide: ['$passCount', '$totalCount'] }, 100] }, 1],
          },
          totalStudents: '$totalCount',
        },
      },
      { $sort: { avgPercentage: -1 } },
    ]),
    Fee.aggregate([
      {
        $group: {
          _id: '$feeType',
          totalAmount: { $sum: '$amount' },
          paidAmount: { $sum: '$paidAmount' },
          invoices: { $sum: 1 },
        },
      },
      {
        $project: {
          _id: 0,
          feeType: '$_id',
          totalAmount: 1,
          paidAmount: 1,
          pendingAmount: { $subtract: ['$totalAmount', '$paidAmount'] },
          invoices: 1,
        },
      },
    ]),
    Attendance.aggregate([
      {
        $group: {
          _id: '$student',
          total: { $sum: 1 },
          attended: {
            $sum: { $cond: [{ $in: ['$status', ['PRESENT', 'LATE']] }, 1, 0] },
          },
        },
      },
      {
        $project: {
          total: 1,
          attended: 1,
          percentage: {
            $round: [{ $multiply: [{ $divide: ['$attended', '$total'] }, 100] }, 1],
          },
        },
      },
      { $match: { percentage: { $lt: 75 } } },
      {
        $lookup: {
          from: 'students',
          localField: '_id',
          foreignField: '_id',
          as: 'student',
        },
      },
      { $unwind: '$student' },
      {
        $lookup: {
          from: 'users',
          localField: 'student.user',
          foreignField: '_id',
          as: 'user',
        },
      },
      { $unwind: '$user' },
      {
        $project: {
          _id: 0,
          studentId: '$student.studentId',
          name: '$user.name',
          email: '$user.email',
          semester: '$student.semester',
          total: 1,
          attended: 1,
          percentage: 1,
        },
      },
      { $sort: { percentage: 1 } },
      { $limit: 15 },
    ]),
  ]);

  sendResponse(res, 200, 'Analytics reports fetched', {
    departmentStats,
    examPerformance,
    feeSummaryByType,
    lowAttendanceStudents,
  });
});
