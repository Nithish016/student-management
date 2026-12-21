import { Timetable } from '../models/Timetable.js';
import { Department } from '../models/Department.js';
import { Course } from '../models/Course.js';
import { Subject } from '../models/Subject.js';
import { Faculty } from '../models/Faculty.js';
import { Student } from '../models/Student.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendResponse } from '../utils/ApiResponse.js';
import { ApiError } from '../utils/ApiError.js';
import { createSystemNotification } from '../services/notificationService.js';

const DAY_NAMES = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
const DAY_ORDER = {
  MONDAY: 1,
  TUESDAY: 2,
  WEDNESDAY: 3,
  THURSDAY: 4,
  FRIDAY: 5,
  SATURDAY: 6,
};

const populateTimetableQuery = (query) =>
  query
    .populate('departmentId', 'name code')
    .populate('courseId', 'name code')
    .populate('subjectId', 'name code credits')
    .populate({
      path: 'facultyId',
      select: 'employeeId designation department',
      populate: { path: 'user', select: 'name email' },
    });

const sortSlots = (slots) =>
  slots.sort((a, b) => {
    const dayDiff = (DAY_ORDER[a.dayOfWeek] || 99) - (DAY_ORDER[b.dayOfWeek] || 99);
    if (dayDiff !== 0) return dayDiff;
    return String(a.startTime).localeCompare(String(b.startTime));
  });

const buildScopedFilter = async (req, { forceToday = false } = {}) => {
  const {
    departmentId,
    courseId,
    semester,
    section,
    dayOfWeek,
    facultyId,
    subjectId,
    roomNumber,
    academicYear,
    status,
  } = req.query;

  const filter = {};
  const todayDay = DAY_NAMES[new Date().getDay()];

  if (req.user.role === 'STUDENT') {
    const student = await Student.findOne({ user: req.user._id });
    if (!student) throw new ApiError(404, 'Student profile not found');
    filter.courseId = student.course;
    filter.semester = student.semester;
    filter.section = student.section || 'A';
    filter.status = 'ACTIVE';
  } else if (req.user.role === 'FACULTY') {
    const faculty = await Faculty.findOne({ user: req.user._id });
    if (!faculty) throw new ApiError(404, 'Faculty profile not found');
    filter.facultyId = faculty._id;
    filter.status = 'ACTIVE';
  } else {
    if (departmentId) filter.departmentId = departmentId;
    if (courseId) filter.courseId = courseId;
    if (semester) filter.semester = Number(semester);
    if (section) filter.section = String(section).toUpperCase().trim();
    if (facultyId) filter.facultyId = facultyId;
    if (subjectId) filter.subjectId = subjectId;
    if (roomNumber) filter.roomNumber = String(roomNumber).toUpperCase().trim();
    if (status && status !== 'ALL') filter.status = status;
  }

  if (academicYear) filter.academicYear = academicYear;
  if (forceToday) {
    filter.dayOfWeek = todayDay;
  } else if (dayOfWeek) {
    filter.dayOfWeek = String(dayOfWeek).toUpperCase().trim();
  }

  return { filter, todayDay };
};

export const getTimetable = asyncHandler(async (req, res) => {
  const { filter, todayDay } = await buildScopedFilter(req);

  const slots = await populateTimetableQuery(Timetable.find(filter));
  const sorted = sortSlots(slots);

  const todayCount = sorted.filter(
    (slot) => slot.dayOfWeek === todayDay && slot.status === 'ACTIVE'
  ).length;

  sendResponse(res, 200, 'Timetable fetched successfully', sorted, {
    todayDay,
    count: sorted.length,
    todayCount,
  });
});

export const getTodayTimetable = asyncHandler(async (req, res) => {
  const { filter, todayDay } = await buildScopedFilter(req, { forceToday: true });

  if (todayDay === 'SUNDAY') {
    return sendResponse(res, 200, 'No scheduled classes on Sunday', [], {
      todayDay,
      isWeekend: true,
      count: 0,
    });
  }

  const slots = await populateTimetableQuery(Timetable.find(filter));
  const sorted = sortSlots(slots);

  sendResponse(res, 200, "Today's timetable fetched successfully", sorted, {
    todayDay,
    isWeekend: false,
    count: sorted.length,
  });
});

export const createTimetableEntry = asyncHandler(async (req, res) => {
  const { departmentId, courseId, subjectId, facultyId } = req.body;

  const [dept, course, subject, faculty] = await Promise.all([
    Department.findById(departmentId),
    Course.findById(courseId),
    Subject.findById(subjectId),
    Faculty.findById(facultyId),
  ]);

  if (!dept) throw new ApiError(404, 'Department not found');
  if (!course) throw new ApiError(404, 'Course not found');
  if (!subject) throw new ApiError(404, 'Subject not found');
  if (!faculty) throw new ApiError(404, 'Faculty member not found');

  const created = await Timetable.create(req.body);
  const populated = await populateTimetableQuery(Timetable.findById(created._id));

  await createSystemNotification({
    title: `Timetable Scheduled: ${subject.code}`,
    message: `${subject.code} — ${subject.name} added on ${created.dayOfWeek} (${created.startTime}–${created.endTime}) in Room ${created.roomNumber}.`,
    category: 'TIMETABLE',
    type: 'INFO',
    targetRole: 'CLASS',
    targetCourse: created.courseId,
    targetSemester: created.semester,
    targetSection: created.section,
    createdBy: req.user._id,
    link: '/student/timetable',
    sendEmail: true,
    senderName: req.user.name,
    emailDetails: [
      { label: 'Subject', value: `${subject.code} — ${subject.name}` },
      { label: 'Day & Time', value: `${created.dayOfWeek} (${created.startTime}–${created.endTime})` },
      { label: 'Classroom', value: created.roomNumber },
      { label: 'Section', value: `Sem ${created.semester} Sec ${created.section}` },
    ],
  });

  if (faculty.user) {
    await createSystemNotification({
      title: `Class Schedule Assigned: ${subject.code}`,
      message: `You have been scheduled to teach ${subject.code} on ${created.dayOfWeek} (${created.startTime}–${created.endTime}) in Room ${created.roomNumber}.`,
      category: 'TIMETABLE',
      type: 'INFO',
      targetRole: 'SPECIFIC',
      recipients: [faculty.user],
      createdBy: req.user._id,
      link: '/faculty/timetable',
      sendEmail: true,
      senderName: req.user.name,
    });
  }

  sendResponse(res, 201, 'Timetable slot created successfully', populated);
});

export const updateTimetableEntry = asyncHandler(async (req, res) => {
  const existing = await Timetable.findById(req.params.id);
  if (!existing) throw new ApiError(404, 'Timetable slot not found');

  const allowedFields = [
    'departmentId',
    'courseId',
    'semester',
    'section',
    'subjectId',
    'facultyId',
    'dayOfWeek',
    'startTime',
    'endTime',
    'roomNumber',
    'academicYear',
    'status',
  ];

  for (const key of allowedFields) {
    if (req.body[key] !== undefined) {
      existing[key] = req.body[key];
    }
  }

  await existing.save();
  const populated = await populateTimetableQuery(Timetable.findById(existing._id));

  await createSystemNotification({
    title: `Timetable Updated: ${populated.subjectId?.code || 'Class'}`,
    message: `${populated.subjectId?.code || ''} updated to ${populated.dayOfWeek} (${populated.startTime}–${populated.endTime}), Room ${populated.roomNumber} (${populated.status}).`,
    category: 'TIMETABLE',
    type: populated.status === 'CANCELLED' ? 'WARNING' : 'INFO',
    targetRole: 'CLASS',
    targetCourse: existing.courseId,
    targetSemester: existing.semester,
    targetSection: existing.section,
    createdBy: req.user._id,
    link: '/student/timetable',
    sendEmail: true,
    senderName: req.user.name,
    emailDetails: [
      { label: 'Subject', value: `${populated.subjectId?.code || ''} — ${populated.subjectId?.name || ''}` },
      { label: 'Day & Time', value: `${populated.dayOfWeek} (${populated.startTime}–${populated.endTime})` },
      { label: 'Classroom', value: populated.roomNumber },
      { label: 'Status', value: populated.status },
    ],
  });

  if (populated.facultyId?.user?._id) {
    await createSystemNotification({
      title: `Timetable Change: ${populated.subjectId?.code || 'Class'}`,
      message: `Your class slot is updated to ${populated.dayOfWeek} (${populated.startTime}–${populated.endTime}), Room ${populated.roomNumber} (${populated.status}).`,
      category: 'TIMETABLE',
      type: populated.status === 'CANCELLED' ? 'WARNING' : 'INFO',
      targetRole: 'SPECIFIC',
      recipients: [populated.facultyId.user._id],
      createdBy: req.user._id,
      link: '/faculty/timetable',
      sendEmail: true,
      senderName: req.user.name,
    });
  }

  sendResponse(res, 200, 'Timetable slot updated successfully', populated);
});

export const deleteTimetableEntry = asyncHandler(async (req, res) => {
  const deleted = await Timetable.findByIdAndDelete(req.params.id);
  if (!deleted) throw new ApiError(404, 'Timetable slot not found');

  await createSystemNotification({
    title: 'Timetable Slot Removed',
    message: `The ${deleted.dayOfWeek} (${deleted.startTime}–${deleted.endTime}) session in Room ${deleted.roomNumber} has been removed from the timetable.`,
    category: 'TIMETABLE',
    type: 'WARNING',
    targetRole: 'CLASS',
    targetCourse: deleted.courseId,
    targetSemester: deleted.semester,
    targetSection: deleted.section,
    createdBy: req.user._id,
    link: '/student/timetable',
    sendEmail: true,
    senderName: req.user.name,
  });

  sendResponse(res, 200, 'Timetable slot deleted successfully');
});
