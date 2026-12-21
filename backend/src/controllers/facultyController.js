import { Faculty } from '../models/Faculty.js';
import { User } from '../models/User.js';
import { Subject } from '../models/Subject.js';
import { Department } from '../models/Department.js';
import { Student } from '../models/Student.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendResponse } from '../utils/ApiResponse.js';
import { ApiError } from '../utils/ApiError.js';
import { getPagination, buildPaginationMeta } from '../utils/pagination.js';

const generateUniqueEmployeeId = async () => {
  const year = new Date().getFullYear();
  let seq = (await Faculty.countDocuments()) + 1;
  while (true) {
    const candidate = `FAC${year}${String(seq).padStart(4, '0')}`;
    const exists = await Faculty.exists({ employeeId: candidate });
    if (!exists) return candidate;
    seq += 1;
  }
};

export const getFacultyList = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const { search, department, status, sortBy = 'createdAt', sortOrder = 'desc', all } = req.query;

  const filter = {};
  if (department) filter.department = department;
  if (status) filter.status = status;

  if (search) {
    const matchingUsers = await User.find({
      role: 'FACULTY',
      $or: [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
      ],
    }).select('_id');
    const userIds = matchingUsers.map((u) => u._id);
    filter.$or = [
      { employeeId: { $regex: search, $options: 'i' } },
      { designation: { $regex: search, $options: 'i' } },
      { specialization: { $regex: search, $options: 'i' } },
      { user: { $in: userIds } },
    ];
  }

  const allowedSortFields = ['createdAt', 'employeeId', 'designation', 'salary', 'status'];
  const safeSortField = allowedSortFields.includes(sortBy) ? sortBy : 'createdAt';
  const sortOptions = { [safeSortField]: sortOrder === 'asc' ? 1 : -1 };

  const projection = req.user.role === 'ADMIN' ? '' : '-salary';
  const query = Faculty.find(filter)
    .select(projection)
    .populate('user', 'name email phone avatar isActive lastLogin')
    .populate('department', 'name code')
    .sort(sortOptions);

  if (all === 'true') {
    const items = await query;
    return sendResponse(res, 200, 'Faculty fetched', items);
  }

  const [facultyList, total] = await Promise.all([
    query.skip(skip).limit(limit),
    Faculty.countDocuments(filter),
  ]);

  const enriched = await Promise.all(
    facultyList.map(async (fac) => {
      const assignedSubjects = await Subject.find({ faculty: fac._id })
        .populate('course', 'name code')
        .select('name code semester course');
      return { ...fac.toObject(), assignedSubjects };
    })
  );

  sendResponse(res, 200, 'Faculty fetched', enriched, buildPaginationMeta(total, page, limit));
});

export const getFacultyById = asyncHandler(async (req, res) => {
  const projection = req.user.role === 'ADMIN' ? '' : '-salary';
  const fac = await Faculty.findById(req.params.id)
    .select(projection)
    .populate('user', 'name email phone avatar isActive lastLogin')
    .populate('department', 'name code');

  if (!fac) throw new ApiError(404, 'Faculty member not found');

  const assignedSubjects = await Subject.find({ faculty: fac._id })
    .populate('course', 'name code')
    .populate('department', 'name code')
    .select('name code semester credits course department');

  const courseIds = [...new Set(assignedSubjects.map((s) => s.course?._id).filter(Boolean))];
  const assignedStudentsCount =
    courseIds.length > 0 ? await Student.countDocuments({ course: { $in: courseIds }, status: 'ACTIVE' }) : 0;

  sendResponse(res, 200, 'Faculty details fetched', {
    ...fac.toObject(),
    assignedSubjects,
    assignedStudentsCount,
  });
});

export const createFaculty = asyncHandler(async (req, res) => {
  const existing = await User.findOne({ email: req.body.email.toLowerCase() });
  if (existing) throw new ApiError(409, 'Email is already registered');

  const dept = await Department.findById(req.body.department);
  if (!dept) throw new ApiError(400, 'Selected department does not exist');

  const employeeId = req.body.employeeId?.toUpperCase() || (await generateUniqueEmployeeId());
  if (await Faculty.exists({ employeeId })) {
    throw new ApiError(409, `Employee ID '${employeeId}' is already in use`);
  }

  const user = await User.create({
    name: req.body.name,
    email: req.body.email,
    password: req.body.password || 'Faculty@123',
    phone: req.body.phone || '',
    role: 'FACULTY',
  });

  let faculty;
  try {
    faculty = await Faculty.create({
      user: user._id,
      employeeId,
      department: req.body.department,
      designation: req.body.designation || 'Assistant Professor',
      qualification: req.body.qualification || '',
      specialization: req.body.specialization || '',
      joiningDate: req.body.joiningDate || new Date(),
      salary: req.body.salary || 0,
      officeLocation: req.body.officeLocation || '',
      status: req.body.status || 'ACTIVE',
    });
  } catch (err) {
    await User.findByIdAndDelete(user._id);
    throw err;
  }

  if (Array.isArray(req.body.assignedSubjects) && req.body.assignedSubjects.length > 0) {
    await Promise.all([
      Subject.updateMany(
        { _id: { $in: req.body.assignedSubjects } },
        { $set: { faculty: faculty._id } }
      ),
      Faculty.findByIdAndUpdate(faculty._id, { assignedSubjects: req.body.assignedSubjects }),
    ]);
  }

  const [populated, assignedSubjects] = await Promise.all([
    Faculty.findById(faculty._id)
      .populate('user', 'name email phone avatar isActive')
      .populate('department', 'name code'),
    Subject.find({ faculty: faculty._id }).select('name code semester'),
  ]);

  sendResponse(res, 201, 'Faculty member created successfully', {
    ...populated.toObject(),
    assignedSubjects,
  });
});

export const updateFaculty = asyncHandler(async (req, res) => {
  const fac = await Faculty.findById(req.params.id);
  if (!fac) throw new ApiError(404, 'Faculty member not found');

  if (req.body.email) {
    const emailOwner = await User.findOne({ email: req.body.email.toLowerCase(), _id: { $ne: fac.user } });
    if (emailOwner) throw new ApiError(409, 'Email is already in use by another account');
  }

  if (req.body.employeeId) {
    const idOwner = await Faculty.findOne({
      employeeId: req.body.employeeId.toUpperCase(),
      _id: { $ne: fac._id },
    });
    if (idOwner) throw new ApiError(409, `Employee ID '${req.body.employeeId}' is already assigned`);
  }

  const userUpdates = {};
  if (req.body.name !== undefined) userUpdates.name = req.body.name;
  if (req.body.email !== undefined) userUpdates.email = req.body.email;
  if (req.body.phone !== undefined) userUpdates.phone = req.body.phone;
  if (req.body.status !== undefined) {
    userUpdates.isActive = req.body.status !== 'INACTIVE';
  }

  if (Object.keys(userUpdates).length > 0) {
    await User.findByIdAndUpdate(fac.user, userUpdates, { runValidators: true });
  }

  const facUpdates = { ...req.body };
  delete facUpdates.name;
  delete facUpdates.email;
  delete facUpdates.phone;
  delete facUpdates.assignedSubjects;

  const updated = await Faculty.findByIdAndUpdate(req.params.id, facUpdates, {
    new: true,
    runValidators: true,
  })
    .populate('user', 'name email phone avatar isActive')
    .populate('department', 'name code');

  if (Array.isArray(req.body.assignedSubjects)) {
    await Subject.updateMany({ faculty: fac._id }, { $set: { faculty: null } });
    if (req.body.assignedSubjects.length > 0) {
      await Subject.updateMany(
        { _id: { $in: req.body.assignedSubjects } },
        { $set: { faculty: fac._id } }
      );
    }
    await Faculty.findByIdAndUpdate(fac._id, { assignedSubjects: req.body.assignedSubjects });
  }

  const assignedSubjects = await Subject.find({ faculty: fac._id }).select('name code semester');

  sendResponse(res, 200, 'Faculty member updated successfully', {
    ...updated.toObject(),
    assignedSubjects,
  });
});

export const toggleFacultyStatus = asyncHandler(async (req, res) => {
  const fac = await Faculty.findById(req.params.id);
  if (!fac) throw new ApiError(404, 'Faculty member not found');

  const nextStatus =
    req.body?.status || (fac.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE');

  fac.status = nextStatus;
  await fac.save();
  await User.findByIdAndUpdate(fac.user, { isActive: nextStatus !== 'INACTIVE' });

  const populated = await Faculty.findById(fac._id)
    .populate('user', 'name email phone avatar isActive')
    .populate('department', 'name code');

  sendResponse(res, 200, `Faculty account marked ${nextStatus}`, populated);
});

export const deleteFaculty = asyncHandler(async (req, res) => {
  const fac = await Faculty.findById(req.params.id);
  if (!fac) throw new ApiError(404, 'Faculty member not found');

  await Promise.all([
    Subject.updateMany({ faculty: fac._id }, { $set: { faculty: null } }),
    Department.updateMany({ hod: fac._id }, { $set: { hod: null } }),
    User.findByIdAndDelete(fac.user),
    fac.deleteOne(),
  ]);

  sendResponse(res, 200, 'Faculty member deleted successfully');
});
