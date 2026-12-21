import { Subject } from '../models/Subject.js';
import { Faculty } from '../models/Faculty.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendResponse } from '../utils/ApiResponse.js';
import { ApiError } from '../utils/ApiError.js';
import { getPagination, buildPaginationMeta } from '../utils/pagination.js';

export const getSubjects = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const { search, course, department, semester, faculty, all } = req.query;

  const filter = {};
  if (course) filter.course = course;
  if (department) filter.department = department;
  if (semester) filter.semester = Number(semester);
  if (faculty) filter.faculty = faculty;

  // Scope subjects when faculty requests "mine=true"
  if (req.user.role === 'FACULTY' && req.query.mine === 'true') {
    const fac = await Faculty.findOne({ user: req.user._id });
    if (fac) filter.faculty = fac._id;
  }

  if (search) {
    filter.$or = [
      { name: { $regex: search, $options: 'i' } },
      { code: { $regex: search, $options: 'i' } },
    ];
  }

  const query = Subject.find(filter)
    .populate('course', 'name code')
    .populate('department', 'name code')
    .populate({
      path: 'faculty',
      select: 'employeeId designation',
      populate: { path: 'user', select: 'name email' },
    })
    .sort({ semester: 1, name: 1 });

  if (all === 'true') {
    const items = await query;
    return sendResponse(res, 200, 'Subjects fetched', items);
  }

  const [subjects, total] = await Promise.all([
    query.skip(skip).limit(limit),
    Subject.countDocuments(filter),
  ]);

  sendResponse(res, 200, 'Subjects fetched', subjects, buildPaginationMeta(total, page, limit));
});

export const createSubject = asyncHandler(async (req, res) => {
  const subject = await Subject.create({
    ...req.body,
    faculty: req.body.faculty || null,
  });
  if (subject.faculty) {
    await Faculty.findByIdAndUpdate(subject.faculty, { $addToSet: { assignedSubjects: subject._id } });
  }
  const populated = await Subject.findById(subject._id)
    .populate('course', 'name code')
    .populate('department', 'name code')
    .populate({
      path: 'faculty',
      select: 'employeeId designation',
      populate: { path: 'user', select: 'name email' },
    });
  sendResponse(res, 201, 'Subject created successfully', populated);
});

export const updateSubject = asyncHandler(async (req, res) => {
  const existing = await Subject.findById(req.params.id);
  if (!existing) throw new ApiError(404, 'Subject not found');

  const payload = { ...req.body };
  if (payload.faculty === '') payload.faculty = null;

  const subject = await Subject.findByIdAndUpdate(req.params.id, payload, {
    new: true,
    runValidators: true,
  })
    .populate('course', 'name code')
    .populate('department', 'name code')
    .populate({
      path: 'faculty',
      select: 'employeeId designation',
      populate: { path: 'user', select: 'name email' },
    });

  if (payload.faculty !== undefined && String(existing.faculty || '') !== String(payload.faculty || '')) {
    if (existing.faculty) {
      await Faculty.findByIdAndUpdate(existing.faculty, { $pull: { assignedSubjects: existing._id } });
    }
    if (payload.faculty) {
      await Faculty.findByIdAndUpdate(payload.faculty, { $addToSet: { assignedSubjects: existing._id } });
    }
  }

  sendResponse(res, 200, 'Subject updated successfully', subject);
});

export const deleteSubject = asyncHandler(async (req, res) => {
  const subject = await Subject.findByIdAndDelete(req.params.id);
  if (!subject) throw new ApiError(404, 'Subject not found');
  if (subject.faculty) {
    await Faculty.findByIdAndUpdate(subject.faculty, { $pull: { assignedSubjects: subject._id } });
  }
  sendResponse(res, 200, 'Subject deleted successfully');
});
