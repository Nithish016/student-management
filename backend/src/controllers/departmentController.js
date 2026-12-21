import { Department } from '../models/Department.js';
import { Course } from '../models/Course.js';
import { Faculty } from '../models/Faculty.js';
import { Student } from '../models/Student.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendResponse } from '../utils/ApiResponse.js';
import { ApiError } from '../utils/ApiError.js';
import { getPagination, buildPaginationMeta } from '../utils/pagination.js';

export const getDepartments = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const { search, status, all } = req.query;

  const filter = {};
  if (status) filter.status = status;
  if (search) {
    filter.$or = [
      { name: { $regex: search, $options: 'i' } },
      { code: { $regex: search, $options: 'i' } },
    ];
  }

  const query = Department.find(filter)
    .populate({
      path: 'hod',
      populate: { path: 'user', select: 'name email' },
    })
    .sort({ name: 1 });

  if (all === 'true') {
    const items = await query;
    return sendResponse(res, 200, 'Departments fetched', items);
  }

  const [departments, total] = await Promise.all([
    query.skip(skip).limit(limit),
    Department.countDocuments(filter),
  ]);

  const enriched = await Promise.all(
    departments.map(async (dept) => {
      const [facultyCount, studentCount, courseCount] = await Promise.all([
        Faculty.countDocuments({ department: dept._id }),
        Student.countDocuments({ department: dept._id }),
        Course.countDocuments({ department: dept._id }),
      ]);
      return { ...dept.toObject(), facultyCount, studentCount, courseCount };
    })
  );

  sendResponse(res, 200, 'Departments fetched', enriched, buildPaginationMeta(total, page, limit));
});

export const getDepartmentById = asyncHandler(async (req, res) => {
  const dept = await Department.findById(req.params.id).populate({
    path: 'hod',
    populate: { path: 'user', select: 'name email' },
  });
  if (!dept) throw new ApiError(404, 'Department not found');

  const [facultyCount, studentCount, courseCount] = await Promise.all([
    Faculty.countDocuments({ department: dept._id }),
    Student.countDocuments({ department: dept._id }),
    Course.countDocuments({ department: dept._id }),
  ]);

  sendResponse(res, 200, 'Department fetched', {
    ...dept.toObject(),
    facultyCount,
    studentCount,
    courseCount,
  });
});

export const createDepartment = asyncHandler(async (req, res) => {
  const dept = await Department.create(req.body);
  sendResponse(res, 201, 'Department created successfully', dept);
});

export const updateDepartment = asyncHandler(async (req, res) => {
  const dept = await Department.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
    runValidators: true,
  }).populate({
    path: 'hod',
    populate: { path: 'user', select: 'name email' },
  });
  if (!dept) throw new ApiError(404, 'Department not found');
  sendResponse(res, 200, 'Department updated successfully', dept);
});

export const deleteDepartment = asyncHandler(async (req, res) => {
  const dept = await Department.findById(req.params.id);
  if (!dept) throw new ApiError(404, 'Department not found');

  const [courses, students, faculty] = await Promise.all([
    Course.countDocuments({ department: dept._id }),
    Student.countDocuments({ department: dept._id }),
    Faculty.countDocuments({ department: dept._id }),
  ]);
  if (courses > 0 || students > 0 || faculty > 0) {
    throw new ApiError(
      400,
      'Cannot delete department with linked courses, faculty, or students. Reassign or remove them first.'
    );
  }

  await dept.deleteOne();
  sendResponse(res, 200, 'Department deleted successfully');
});
