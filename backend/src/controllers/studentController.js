import { Student } from '../models/Student.js';
import { User } from '../models/User.js';
import { Faculty } from '../models/Faculty.js';
import { Department } from '../models/Department.js';
import { Course } from '../models/Course.js';
import { Subject } from '../models/Subject.js';
import { Attendance } from '../models/Attendance.js';
import { Marks } from '../models/Marks.js';
import { Fee } from '../models/Fee.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendResponse } from '../utils/ApiResponse.js';
import { ApiError } from '../utils/ApiError.js';
import { getPagination, buildPaginationMeta } from '../utils/pagination.js';
import { createSystemNotification } from '../services/notificationService.js';

const generateUniqueStudentId = async () => {
  const year = new Date().getFullYear();
  let seq = (await Student.countDocuments()) + 1;
  while (true) {
    const candidate = `STU${year}${String(seq).padStart(4, '0')}`;
    const exists = await Student.exists({ studentId: candidate });
    if (!exists) return candidate;
    seq += 1;
  }
};

export const getStudents = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const { search, department, course, semester, status, sortBy = 'createdAt', sortOrder = 'desc', all } = req.query;

  const filter = {};
  if (department) filter.department = department;
  if (course) filter.course = course;
  if (semester) filter.semester = Number(semester);
  if (status) filter.status = status;

  if (req.user.role === 'FACULTY') {
    const fac = await Faculty.findOne({ user: req.user._id });
    if (!fac) throw new ApiError(404, 'Faculty profile not found');
    const assignedSubjects = await Subject.find({ faculty: fac._id }).select('course');
    if (assignedSubjects.length > 0) {
      const courseIds = [...new Set(assignedSubjects.map((s) => s.course))];
      if (!filter.course) filter.course = { $in: courseIds };
    } else if (!filter.department) {
      filter.department = fac.department;
    }
  }

  if (search) {
    const matchingUsers = await User.find({
      role: 'STUDENT',
      $or: [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
      ],
    }).select('_id');
    const userIds = matchingUsers.map((u) => u._id);
    filter.$or = [
      { studentId: { $regex: search, $options: 'i' } },
      { batch: { $regex: search, $options: 'i' } },
      { user: { $in: userIds } },
    ];
  }

  const allowedSortFields = ['createdAt', 'studentId', 'semester', 'batch', 'status'];
  const safeSortField = allowedSortFields.includes(sortBy) ? sortBy : 'createdAt';
  const sortOptions = { [safeSortField]: sortOrder === 'asc' ? 1 : -1 };

  const query = Student.find(filter)
    .populate('user', 'name email phone avatar isActive lastLogin')
    .populate('department', 'name code')
    .populate('course', 'name code totalSemesters')
    .sort(sortOptions);

  if (all === 'true') {
    const items = await query;
    return sendResponse(res, 200, 'Students fetched', items);
  }

  const [students, total] = await Promise.all([
    query.skip(skip).limit(limit),
    Student.countDocuments(filter),
  ]);

  sendResponse(res, 200, 'Students fetched', students, buildPaginationMeta(total, page, limit));
});

export const getStudentById = asyncHandler(async (req, res) => {
  const student = await Student.findById(req.params.id)
    .populate('user', 'name email phone avatar isActive lastLogin')
    .populate('department', 'name code')
    .populate('course', 'name code totalSemesters');

  if (!student) throw new ApiError(404, 'Student not found');

  if (req.user.role === 'STUDENT' && String(student.user._id) !== String(req.user._id)) {
    throw new ApiError(403, 'You can only view your own student profile');
  }

  const [attendanceRecords, marksRecords, feeRecords, enrolledSubjects] = await Promise.all([
    Attendance.find({ student: student._id }).populate('subject', 'name code'),
    Marks.find({ student: student._id })
      .populate('subject', 'name code')
      .populate('examination', 'title examType date maxMarks passingMarks status')
      .sort({ createdAt: -1 }),
    Fee.find({ student: student._id }).sort({ dueDate: -1 }),
    Subject.find({ course: student.course._id, semester: student.semester })
      .populate({
        path: 'faculty',
        select: 'employeeId designation',
        populate: { path: 'user', select: 'name' },
      })
      .select('name code credits semester faculty'),
  ]);

  const totalClasses = attendanceRecords.length;
  const attendedClasses = attendanceRecords.filter((a) => ['PRESENT', 'LATE'].includes(a.status)).length;
  const attendancePercentage = totalClasses > 0 ? Number(((attendedClasses / totalClasses) * 100).toFixed(1)) : 0;

  const totalFees = feeRecords.reduce((acc, f) => acc + f.amount, 0);
  const paidFees = feeRecords.reduce((acc, f) => acc + f.paidAmount, 0);

  sendResponse(res, 200, 'Student details fetched', {
    student,
    enrolledSubjects,
    summary: {
      totalClasses,
      attendedClasses,
      attendancePercentage,
      totalExams: marksRecords.length,
      averagePercentage:
        marksRecords.length > 0
          ? Number(
              (marksRecords.reduce((sum, m) => sum + m.percentage, 0) / marksRecords.length).toFixed(1)
            )
          : 0,
      totalFees,
      paidFees,
      pendingFees: Math.max(0, totalFees - paidFees),
    },
    recentMarks: marksRecords.slice(0, 10),
    fees: feeRecords,
  });
});

export const createStudent = asyncHandler(async (req, res) => {
  const existing = await User.findOne({ email: req.body.email.toLowerCase() });
  if (existing) throw new ApiError(409, 'Email is already registered');

  const [dept, course] = await Promise.all([
    Department.findById(req.body.department),
    Course.findById(req.body.course),
  ]);
  if (!dept) throw new ApiError(400, 'Selected department does not exist');
  if (!course) throw new ApiError(400, 'Selected course does not exist');

  const studentId = req.body.studentId?.toUpperCase() || (await generateUniqueStudentId());
  if (await Student.exists({ studentId })) {
    throw new ApiError(409, `Student ID '${studentId}' is already in use`);
  }

  const user = await User.create({
    name: req.body.name,
    email: req.body.email,
    password: req.body.password || 'Student@123',
    phone: req.body.phone || '',
    role: 'STUDENT',
  });

  let student;
  try {
    student = await Student.create({
      user: user._id,
      studentId,
      department: req.body.department,
      course: req.body.course,
      semester: req.body.semester || 1,
      batch: req.body.batch || `${new Date().getFullYear()}-${new Date().getFullYear() + 4}`,
      enrollmentDate: req.body.enrollmentDate || new Date(),
      dateOfBirth: req.body.dateOfBirth || null,
      gender: req.body.gender || 'OTHER',
      address: req.body.address || '',
      guardianName: req.body.guardianName || '',
      guardianPhone: req.body.guardianPhone || '',
      status: req.body.status || 'ACTIVE',
    });
  } catch (err) {
    await User.findByIdAndDelete(user._id);
    throw err;
  }

  await createSystemNotification({
    title: 'Welcome to EduManage',
    message: `Your student profile (${studentId}) has been created. Welcome aboard!`,
    type: 'SUCCESS',
    targetRole: 'SPECIFIC',
    recipients: [user._id],
    createdBy: req.user._id,
    link: '/student/dashboard',
  });

  const populated = await Student.findById(student._id)
    .populate('user', 'name email phone avatar isActive')
    .populate('department', 'name code')
    .populate('course', 'name code');

  sendResponse(res, 201, 'Student created successfully', populated);
});

export const updateStudent = asyncHandler(async (req, res) => {
  const student = await Student.findById(req.params.id);
  if (!student) throw new ApiError(404, 'Student not found');

  if (req.body.email) {
    const emailOwner = await User.findOne({ email: req.body.email.toLowerCase(), _id: { $ne: student.user } });
    if (emailOwner) throw new ApiError(409, 'Email is already in use by another account');
  }

  if (req.body.studentId) {
    const idOwner = await Student.findOne({
      studentId: req.body.studentId.toUpperCase(),
      _id: { $ne: student._id },
    });
    if (idOwner) throw new ApiError(409, `Student ID '${req.body.studentId}' is already assigned`);
  }

  const userUpdates = {};
  if (req.body.name !== undefined) userUpdates.name = req.body.name;
  if (req.body.email !== undefined) userUpdates.email = req.body.email;
  if (req.body.phone !== undefined) userUpdates.phone = req.body.phone;
  if (req.body.status !== undefined) {
    userUpdates.isActive = req.body.status === 'ACTIVE';
  }

  if (Object.keys(userUpdates).length > 0) {
    await User.findByIdAndUpdate(student.user, userUpdates, { runValidators: true });
  }

  const studentUpdates = { ...req.body };
  delete studentUpdates.name;
  delete studentUpdates.email;
  delete studentUpdates.phone;

  const updated = await Student.findByIdAndUpdate(req.params.id, studentUpdates, {
    new: true,
    runValidators: true,
  })
    .populate('user', 'name email phone avatar isActive')
    .populate('department', 'name code')
    .populate('course', 'name code');

  sendResponse(res, 200, 'Student updated successfully', updated);
});

export const toggleStudentStatus = asyncHandler(async (req, res) => {
  const student = await Student.findById(req.params.id);
  if (!student) throw new ApiError(404, 'Student not found');

  const nextStatus =
    req.body?.status || (student.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE');

  student.status = nextStatus;
  await student.save();
  await User.findByIdAndUpdate(student.user, { isActive: nextStatus === 'ACTIVE' });

  const populated = await Student.findById(student._id)
    .populate('user', 'name email phone avatar isActive')
    .populate('department', 'name code')
    .populate('course', 'name code');

  sendResponse(res, 200, `Student account marked ${nextStatus}`, populated);
});

export const deleteStudent = asyncHandler(async (req, res) => {
  const student = await Student.findById(req.params.id);
  if (!student) throw new ApiError(404, 'Student not found');

  await Promise.all([
    Attendance.deleteMany({ student: student._id }),
    Marks.deleteMany({ student: student._id }),
    Fee.deleteMany({ student: student._id }),
    User.findByIdAndDelete(student.user),
    student.deleteOne(),
  ]);

  sendResponse(res, 200, 'Student and associated records deleted successfully');
});
