import { Assignment } from '../models/Assignment.js';
import { Submission } from '../models/Submission.js';
import { Subject } from '../models/Subject.js';
import { Faculty } from '../models/Faculty.js';
import { Student } from '../models/Student.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendResponse } from '../utils/ApiResponse.js';
import { ApiError } from '../utils/ApiError.js';
import { getPagination, buildPaginationMeta } from '../utils/pagination.js';
import {
  uploadFileToStorage,
  deleteFileFromStorage,
  resolveLocalUploadPath,
} from '../services/storageService.js';
import { createSystemNotification } from '../services/notificationService.js';

export const evaluateSubmissionDeadline = (assignment, now = new Date()) => {
  if (!assignment || assignment.status !== 'PUBLISHED') {
    return {
      allowed: false,
      statusCode: 400,
      message: 'Submissions are closed for this assignment.',
    };
  }
  const due = new Date(assignment.dueDate);
  if (now > due) {
    if (!assignment.allowLateSubmission) {
      return {
        allowed: false,
        statusCode: 400,
        message: 'Submission deadline has passed and late submissions are not allowed.',
      };
    }
    return { allowed: true, isLate: true, status: 'LATE' };
  }
  return { allowed: true, isLate: false, status: 'SUBMITTED' };
};

const getFacultyForUser = async (userId) => {
  const faculty = await Faculty.findOne({ user: userId });
  if (!faculty) throw new ApiError(403, 'Faculty profile not found');
  return faculty;
};

const assertFacultyOwnsAssignment = async (reqUser, assignment) => {
  if (reqUser.role === 'ADMIN') return null;
  const faculty = await getFacultyForUser(reqUser._id);
  if (String(assignment.facultyId?._id || assignment.facultyId) !== String(faculty._id)) {
    throw new ApiError(403, 'You do not have permission to manage this assignment');
  }
  return faculty;
};

const sendStoredFile = async (res, url, fileMetadata, fallbackName) => {
  if (fileMetadata?.storageProvider === 'local' && fileMetadata.publicId) {
    const diskPath = resolveLocalUploadPath(fileMetadata.publicId);
    if (!diskPath) throw new ApiError(404, 'Stored file not found');
    return res.download(diskPath, fileMetadata.fileName || fallbackName);
  }

  if (url && /^https?:\/\//i.test(url)) {
    try {
      const upstream = await fetch(url);
      if (upstream.ok) {
        const buffer = Buffer.from(await upstream.arrayBuffer());
        const fileName = fileMetadata?.fileName || fallbackName;
        res.setHeader(
          'Content-Type',
          fileMetadata?.mimeType || upstream.headers.get('content-type') || 'application/octet-stream'
        );
        res.setHeader('Content-Disposition', `attachment; filename="${fileName.replace(/"/g, '')}"`);
        return res.send(buffer);
      }
    } catch {
      // fall through to redirect
    }
    return res.redirect(url);
  }

  throw new ApiError(404, 'No downloadable file attached');
};

export const getAssignments = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const { subjectId, courseId, departmentId, semester, status, search, all } = req.query;

  const filter = {};
  if (subjectId) filter.subjectId = subjectId;
  if (courseId) filter.courseId = courseId;
  if (departmentId) filter.departmentId = departmentId;
  if (semester) filter.semester = Number(semester);
  if (status) filter.status = status;
  if (search) {
    filter.$or = [
      { title: { $regex: search, $options: 'i' } },
      { description: { $regex: search, $options: 'i' } },
    ];
  }

  let studentDoc = null;
  if (req.user.role === 'STUDENT') {
    studentDoc = await Student.findOne({ user: req.user._id });
    if (!studentDoc) throw new ApiError(404, 'Student profile not found');
    filter.courseId = studentDoc.course;
    filter.semester = studentDoc.semester;
    if (!status) filter.status = { $in: ['PUBLISHED', 'CLOSED'] };
  } else if (req.user.role === 'FACULTY') {
    const facultyDoc = await getFacultyForUser(req.user._id);
    filter.facultyId = facultyDoc._id;
  }

  const baseQuery = Assignment.find(filter)
    .populate('departmentId', 'name code')
    .populate('courseId', 'name code')
    .populate('subjectId', 'name code credits')
    .populate({
      path: 'facultyId',
      select: 'employeeId designation',
      populate: { path: 'user', select: 'name email' },
    })
    .sort({ dueDate: 1, createdAt: -1 });

  const total = await Assignment.countDocuments(filter);
  const assignments = all === 'true' ? await baseQuery : await baseQuery.skip(skip).limit(limit);

  let enriched = assignments.map((a) => a.toObject());
  const ids = enriched.map((a) => a._id);

  if (ids.length > 0 && req.user.role === 'STUDENT' && studentDoc) {
    const mySubs = await Submission.find({
      assignmentId: { $in: ids },
      studentId: studentDoc._id,
    });
    const subMap = new Map(mySubs.map((s) => [String(s.assignmentId), s.toObject()]));
    enriched = enriched.map((a) => ({
      ...a,
      mySubmission: subMap.get(String(a._id)) || null,
    }));
  } else if (ids.length > 0) {
    const stats = await Submission.aggregate([
      { $match: { assignmentId: { $in: ids } } },
      {
        $group: {
          _id: '$assignmentId',
          submissionCount: { $sum: 1 },
          gradedCount: { $sum: { $cond: [{ $eq: ['$status', 'GRADED'] }, 1, 0] } },
        },
      },
    ]);
    const statsMap = new Map(stats.map((s) => [String(s._id), s]));
    enriched = enriched.map((a) => {
      const st = statsMap.get(String(a._id));
      return {
        ...a,
        submissionCount: st?.submissionCount || 0,
        gradedCount: st?.gradedCount || 0,
      };
    });
  }

  sendResponse(
    res,
    200,
    'Assignments fetched successfully',
    enriched,
    all === 'true' ? null : buildPaginationMeta(total, page, limit)
  );
});

export const getAssignmentById = asyncHandler(async (req, res) => {
  const assignment = await Assignment.findById(req.params.id)
    .populate('departmentId', 'name code')
    .populate('courseId', 'name code')
    .populate('subjectId', 'name code credits semester')
    .populate({
      path: 'facultyId',
      select: 'employeeId designation',
      populate: { path: 'user', select: 'name email' },
    });

  if (!assignment) throw new ApiError(404, 'Assignment not found');

  const data = assignment.toObject();

  if (req.user.role === 'STUDENT') {
    const student = await Student.findOne({ user: req.user._id });
    if (!student) throw new ApiError(404, 'Student profile not found');
    if (
      assignment.status === 'DRAFT' ||
      (assignment.courseId && String(assignment.courseId._id) !== String(student.course))
    ) {
      throw new ApiError(403, 'You do not have access to this assignment');
    }
    const mySubmission = await Submission.findOne({
      assignmentId: assignment._id,
      studentId: student._id,
    });
    data.mySubmission = mySubmission ? mySubmission.toObject() : null;
  } else {
    if (req.user.role === 'FACULTY') {
      await assertFacultyOwnsAssignment(req.user, assignment);
    }
    const [submissionCount, gradedCount] = await Promise.all([
      Submission.countDocuments({ assignmentId: assignment._id }),
      Submission.countDocuments({ assignmentId: assignment._id, status: 'GRADED' }),
    ]);
    data.submissionCount = submissionCount;
    data.gradedCount = gradedCount;
  }

  sendResponse(res, 200, 'Assignment fetched successfully', data);
});

export const createAssignment = asyncHandler(async (req, res) => {
  const subjectDoc = await Subject.findById(req.body.subjectId);
  if (!subjectDoc) throw new ApiError(404, 'Subject not found');

  let facultyId = subjectDoc.faculty;
  if (req.user.role === 'FACULTY') {
    const facultyDoc = await getFacultyForUser(req.user._id);
    if (subjectDoc.faculty && String(subjectDoc.faculty) !== String(facultyDoc._id)) {
      throw new ApiError(403, 'You can only create assignments for your assigned subjects');
    }
    facultyId = facultyDoc._id;
  } else if (!facultyId) {
    const fallbackFaculty = await Faculty.findOne({ department: subjectDoc.department });
    if (!fallbackFaculty) throw new ApiError(400, 'Assign a faculty member to this subject first');
    facultyId = fallbackFaculty._id;
  }

  let attachmentUrl = req.body.attachmentUrl || '';
  let attachmentMetadata = attachmentUrl ? { storageProvider: 'external' } : {};

  if (req.file) {
    const uploaded = await uploadFileToStorage(req.file, 'edumanage/assignments');
    attachmentUrl = uploaded.url;
    attachmentMetadata = uploaded.fileMetadata;
  }

  const created = await Assignment.create({
    title: req.body.title,
    description: req.body.description,
    instructions: req.body.instructions || '',
    departmentId: subjectDoc.department,
    courseId: subjectDoc.course,
    semester: subjectDoc.semester,
    subjectId: subjectDoc._id,
    facultyId,
    dueDate: new Date(req.body.dueDate),
    allowLateSubmission: Boolean(req.body.allowLateSubmission),
    maxMarks: Number(req.body.maxMarks) || 100,
    status: req.body.status || 'PUBLISHED',
    attachmentUrl,
    attachmentMetadata,
  });

  if (created.status === 'PUBLISHED') {
    await createSystemNotification({
      title: `New Assignment: ${created.title}`,
      message: `${subjectDoc.code} (${subjectDoc.name}) — Due ${new Date(created.dueDate).toLocaleDateString('en-US')}. Maximum marks: ${created.maxMarks}.`,
      category: 'ASSIGNMENT',
      type: 'INFO',
      targetRole: 'CLASS',
      targetCourse: created.courseId,
      targetSemester: created.semester,
      createdBy: req.user._id,
      link: `/student/assignments/${created._id}`,
      sendEmail: true,
      senderName: req.user.name,
      emailDetails: [
        { label: 'Subject', value: `${subjectDoc.code} — ${subjectDoc.name}` },
        { label: 'Deadline', value: new Date(created.dueDate).toLocaleString('en-US') },
        { label: 'Maximum Marks', value: String(created.maxMarks) },
      ],
    });
  }

  const populated = await Assignment.findById(created._id)
    .populate('departmentId', 'name code')
    .populate('courseId', 'name code')
    .populate('subjectId', 'name code')
    .populate({
      path: 'facultyId',
      select: 'employeeId designation',
      populate: { path: 'user', select: 'name email' },
    });

  sendResponse(res, 201, 'Assignment created successfully', populated);
});

export const updateAssignment = asyncHandler(async (req, res) => {
  const existing = await Assignment.findById(req.params.id);
  if (!existing) throw new ApiError(404, 'Assignment not found');

  await assertFacultyOwnsAssignment(req.user, existing);

  if (req.body.subjectId && String(req.body.subjectId) !== String(existing.subjectId)) {
    const newSubject = await Subject.findById(req.body.subjectId);
    if (!newSubject) throw new ApiError(404, 'Subject not found');
    if (req.user.role === 'FACULTY') {
      const facultyDoc = await getFacultyForUser(req.user._id);
      if (newSubject.faculty && String(newSubject.faculty) !== String(facultyDoc._id)) {
        throw new ApiError(403, 'You can only move assignments to subjects assigned to you');
      }
    }
    existing.subjectId = newSubject._id;
    existing.departmentId = newSubject.department;
    existing.courseId = newSubject.course;
    existing.semester = newSubject.semester;
  }

  const fields = [
    'title',
    'description',
    'instructions',
    'maxMarks',
    'allowLateSubmission',
    'status',
  ];
  for (const field of fields) {
    if (req.body[field] !== undefined) existing[field] = req.body[field];
  }
  if (req.body.dueDate !== undefined) {
    existing.dueDate = new Date(req.body.dueDate);
  }

  if (req.file) {
    await deleteFileFromStorage(existing.attachmentMetadata);
    const uploaded = await uploadFileToStorage(req.file, 'edumanage/assignments');
    existing.attachmentUrl = uploaded.url;
    existing.attachmentMetadata = uploaded.fileMetadata;
  } else if (req.body.attachmentUrl !== undefined && req.body.attachmentUrl !== existing.attachmentUrl) {
    existing.attachmentUrl = req.body.attachmentUrl;
    if (req.body.attachmentUrl) {
      existing.attachmentMetadata = { storageProvider: 'external' };
    }
  }

  await existing.save();

  const populated = await Assignment.findById(existing._id)
    .populate('departmentId', 'name code')
    .populate('courseId', 'name code')
    .populate('subjectId', 'name code')
    .populate({
      path: 'facultyId',
      select: 'employeeId designation',
      populate: { path: 'user', select: 'name email' },
    });

  sendResponse(res, 200, 'Assignment updated successfully', populated);
});

export const deleteAssignment = asyncHandler(async (req, res) => {
  const existing = await Assignment.findById(req.params.id);
  if (!existing) throw new ApiError(404, 'Assignment not found');

  await assertFacultyOwnsAssignment(req.user, existing);

  const submissions = await Submission.find({ assignmentId: existing._id });
  await Promise.all([
    deleteFileFromStorage(existing.attachmentMetadata),
    ...submissions.map((s) => deleteFileFromStorage(s.fileMetadata)),
    Submission.deleteMany({ assignmentId: existing._id }),
    existing.deleteOne(),
  ]);

  sendResponse(res, 200, 'Assignment and related submissions deleted successfully');
});

export const downloadAssignmentAttachment = asyncHandler(async (req, res) => {
  const assignment = await Assignment.findById(req.params.id);
  if (!assignment) throw new ApiError(404, 'Assignment not found');

  if (req.user.role === 'STUDENT') {
    const student = await Student.findOne({ user: req.user._id });
    if (!student || assignment.status === 'DRAFT' || String(assignment.courseId) !== String(student.course)) {
      throw new ApiError(403, 'You do not have permission to download this attachment');
    }
  }

  return sendStoredFile(
    res,
    assignment.attachmentUrl,
    assignment.attachmentMetadata,
    `${assignment.title.replace(/[^a-zA-Z0-9_-]/g, '_')}-attachment`
  );
});

export const submitAssignment = asyncHandler(async (req, res) => {
  const assignment = await Assignment.findById(req.params.id);
  if (!assignment) throw new ApiError(404, 'Assignment not found');

  const student = await Student.findOne({ user: req.user._id });
  if (!student) throw new ApiError(404, 'Student profile not found');

  if (assignment.courseId && String(assignment.courseId) !== String(student.course)) {
    throw new ApiError(403, 'You are not enrolled in this assignment course');
  }

  const deadlineCheck = evaluateSubmissionDeadline(assignment);
  if (!deadlineCheck.allowed) {
    throw new ApiError(deadlineCheck.statusCode, deadlineCheck.message);
  }

  const existing = await Submission.findOne({
    assignmentId: assignment._id,
    studentId: student._id,
  });

  if (existing && existing.status === 'GRADED') {
    throw new ApiError(400, 'This submission has already been graded and cannot be overwritten');
  }

  const content = (req.body.content || '').trim();
  let submissionUrl = (req.body.submissionUrl || '').trim();
  let fileMetadata = submissionUrl ? { storageProvider: 'external' } : {};

  if (!req.file && !submissionUrl && !content) {
    throw new ApiError(400, 'Please upload a submission file or provide submission notes/URL');
  }

  if (req.file) {
    const uploaded = await uploadFileToStorage(req.file, 'edumanage/submissions');
    submissionUrl = uploaded.url;
    fileMetadata = uploaded.fileMetadata;
  }

  const now = new Date();
  let savedSubmission;

  if (existing) {
    const nextVersion = (existing.history?.length || 1) + 1;
    if (existing.history.length === 0) {
      existing.history.push({
        version: 1,
        submissionUrl: existing.submissionUrl,
        content: existing.content,
        fileMetadata: existing.fileMetadata,
        submittedAt: existing.submittedAt,
        status: existing.status === 'LATE' ? 'LATE' : 'SUBMITTED',
      });
    }
    existing.history.push({
      version: nextVersion,
      submissionUrl: submissionUrl || existing.submissionUrl,
      content,
      fileMetadata: req.file || submissionUrl ? fileMetadata : existing.fileMetadata,
      submittedAt: now,
      status: deadlineCheck.status,
    });
    if (submissionUrl) existing.submissionUrl = submissionUrl;
    if (req.file || submissionUrl) existing.fileMetadata = fileMetadata;
    existing.content = content;
    existing.submittedAt = now;
    existing.status = deadlineCheck.status;
    savedSubmission = await existing.save();
  } else {
    savedSubmission = await Submission.create({
      assignmentId: assignment._id,
      studentId: student._id,
      submissionUrl,
      fileMetadata,
      content,
      submittedAt: now,
      status: deadlineCheck.status,
      history: [
        {
          version: 1,
          submissionUrl,
          content,
          fileMetadata,
          submittedAt: now,
          status: deadlineCheck.status,
        },
      ],
    });
  }

  sendResponse(
    res,
    existing ? 200 : 201,
    existing ? 'Assignment resubmitted (history updated)' : 'Assignment submitted successfully',
    savedSubmission
  );
});

export const getAssignmentSubmissions = asyncHandler(async (req, res) => {
  const assignment = await Assignment.findById(req.params.id);
  if (!assignment) throw new ApiError(404, 'Assignment not found');

  await assertFacultyOwnsAssignment(req.user, assignment);

  const submissions = await Submission.find({ assignmentId: assignment._id })
    .populate({
      path: 'studentId',
      select: 'studentId rollNumber semester section',
      populate: { path: 'user', select: 'name email' },
    })
    .populate('gradedBy', 'name role')
    .sort({ submittedAt: -1 });

  sendResponse(res, 200, 'Submissions fetched successfully', submissions);
});

export const downloadSubmissionFile = asyncHandler(async (req, res) => {
  const submission = await Submission.findById(req.params.submissionId).populate('assignmentId');
  if (!submission) throw new ApiError(404, 'Submission not found');

  if (req.user.role === 'STUDENT') {
    const student = await Student.findOne({ user: req.user._id });
    if (!student || String(submission.studentId) !== String(student._id)) {
      throw new ApiError(403, 'You can only download your own submission');
    }
  } else if (req.user.role === 'FACULTY') {
    await assertFacultyOwnsAssignment(req.user, submission.assignmentId);
  }

  return sendStoredFile(
    res,
    submission.submissionUrl,
    submission.fileMetadata,
    `submission-${submission._id}`
  );
});

export const gradeSubmission = asyncHandler(async (req, res) => {
  const submission = await Submission.findById(req.params.submissionId).populate({
    path: 'studentId',
    select: 'user studentId',
  });
  if (!submission) throw new ApiError(404, 'Submission not found');

  const assignment = await Assignment.findById(submission.assignmentId);
  if (!assignment) throw new ApiError(404, 'Parent assignment not found');

  await assertFacultyOwnsAssignment(req.user, assignment);

  const numericMarks = Number(req.body.marks);
  if (numericMarks > assignment.maxMarks) {
    throw new ApiError(400, `Marks cannot exceed maximum marks (${assignment.maxMarks})`);
  }

  submission.marks = numericMarks;
  submission.feedback = req.body.feedback || '';
  submission.status = 'GRADED';
  submission.gradedBy = req.user._id;
  submission.gradedAt = new Date();
  await submission.save();

  if (submission.studentId?.user) {
    await createSystemNotification({
      title: `Assignment Graded: ${assignment.title}`,
      message: `You scored ${numericMarks}/${assignment.maxMarks}.${submission.feedback ? ` Feedback: ${submission.feedback}` : ''}`,
      category: 'ASSIGNMENT',
      type: 'SUCCESS',
      targetRole: 'SPECIFIC',
      recipients: [submission.studentId.user],
      createdBy: req.user._id,
      link: `/student/assignments/${assignment._id}`,
      sendEmail: true,
      senderName: req.user.name,
      emailDetails: [
        { label: 'Score', value: `${numericMarks} / ${assignment.maxMarks}` },
        { label: 'Feedback', value: submission.feedback || 'None provided' },
      ],
    });
  }

  const populated = await Submission.findById(submission._id)
    .populate({
      path: 'studentId',
      select: 'studentId rollNumber semester section',
      populate: { path: 'user', select: 'name email' },
    })
    .populate('gradedBy', 'name role');

  sendResponse(res, 200, 'Submission graded successfully', populated);
});
