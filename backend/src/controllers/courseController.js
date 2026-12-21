import { Course } from '../models/Course.js';
import { Subject } from '../models/Subject.js';
import { Student } from '../models/Student.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendResponse } from '../utils/ApiResponse.js';
import { ApiError } from '../utils/ApiError.js';
import { getPagination, buildPaginationMeta } from '../utils/pagination.js';

export const getCourses = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const { search, department, status, all } = req.query;

  const filter = {};
  if (department) filter.department = department;
  if (status) filter.status = status;
  if (search) {
    filter.$or = [
      { name: { $regex: search, $options: 'i' } },
      { code: { $regex: search, $options: 'i' } },
    ];
  }

  const query = Course.find(filter).populate('department', 'name code').sort({ name: 1 });

  if (all === 'true') {
    const items = await query;
    return sendResponse(res, 200, 'Courses fetched', items);
  }

  const [courses, total] = await Promise.all([
    query.skip(skip).limit(limit),
    Course.countDocuments(filter),
  ]);

  const enriched = await Promise.all(
    courses.map(async (course) => {
      const [subjectCount, studentCount] = await Promise.all([
        Subject.countDocuments({ course: course._id }),
        Student.countDocuments({ course: course._id }),
      ]);
      return { ...course.toObject(), subjectCount, studentCount };
    })
  );

  sendResponse(res, 200, 'Courses fetched', enriched, buildPaginationMeta(total, page, limit));
});

export const createCourse = asyncHandler(async (req, res) => {
  const course = await Course.create(req.body);
  const populated = await course.populate('department', 'name code');
  sendResponse(res, 201, 'Course created successfully', populated);
});

export const updateCourse = asyncHandler(async (req, res) => {
  const course = await Course.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
    runValidators: true,
  }).populate('department', 'name code');
  if (!course) throw new ApiError(404, 'Course not found');
  sendResponse(res, 200, 'Course updated successfully', course);
});

export const deleteCourse = asyncHandler(async (req, res) => {
  const course = await Course.findById(req.params.id);
  if (!course) throw new ApiError(404, 'Course not found');

  const [students, subjects] = await Promise.all([
    Student.countDocuments({ course: course._id }),
    Subject.countDocuments({ course: course._id }),
  ]);
  if (students > 0 || subjects > 0) {
    throw new ApiError(
      400,
      'Cannot delete course with active students or subjects. Remove or reassign them first.'
    );
  }

  await course.deleteOne();
  sendResponse(res, 200, 'Course deleted successfully');
});
