import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Student } from '../models/Student.js';
import { Faculty } from '../models/Faculty.js';
import { Department } from '../models/Department.js';
import { Course } from '../models/Course.js';
import { ApiError } from '../utils/ApiError.js';

export const signAccessToken = (user) => {
  return jwt.sign({ id: user._id, role: user.role, type: 'access' }, env.jwtSecret, {
    expiresIn: env.jwtAccessExpiresIn,
  });
};

export const signRefreshToken = (user) => {
  return jwt.sign({ id: user._id, role: user.role, type: 'refresh' }, env.jwtRefreshSecret, {
    expiresIn: env.jwtRefreshExpiresIn,
  });
};

export const getUserProfileBundle = async (user) => {
  let profile = null;
  if (user.role === 'STUDENT') {
    profile = await Student.findOne({ user: user._id })
      .populate('department', 'name code')
      .populate('course', 'name code totalSemesters');
  } else if (user.role === 'FACULTY') {
    profile = await Faculty.findOne({ user: user._id }).populate('department', 'name code');
  }
  return { user, profile };
};

export const loginUser = async ({ email, password }) => {
  const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
  if (!user) {
    throw new ApiError(401, 'Invalid email or password.');
  }
  if (!user.isActive) {
    throw new ApiError(403, 'Account is deactivated. Please contact administration.');
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw new ApiError(401, 'Invalid email or password.');
  }

  user.lastLogin = new Date();
  await user.save({ validateBeforeSave: false });

  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  const sanitizedUser = user.toJSON();
  const { profile } = await getUserProfileBundle(sanitizedUser);

  return { accessToken, refreshToken, user: sanitizedUser, profile };
};

export const refreshUserSession = async (refreshToken) => {
  if (!refreshToken) {
    throw new ApiError(401, 'Refresh token missing. Please log in again.');
  }

  let decoded;
  try {
    decoded = jwt.verify(refreshToken, env.jwtRefreshSecret);
  } catch {
    throw new ApiError(401, 'Invalid or expired refresh token.');
  }

  if (decoded.type !== 'refresh') {
    throw new ApiError(401, 'Invalid token type.');
  }

  const user = await User.findById(decoded.id);
  if (!user) {
    throw new ApiError(401, 'User account no longer exists.');
  }
  if (!user.isActive) {
    throw new ApiError(403, 'Account is deactivated. Please contact administration.');
  }

  const accessToken = signAccessToken(user);
  const rotatedRefreshToken = signRefreshToken(user);
  const sanitizedUser = user.toJSON();
  const { profile } = await getUserProfileBundle(sanitizedUser);

  return {
    accessToken,
    refreshToken: rotatedRefreshToken,
    user: sanitizedUser,
    profile,
  };
};

export const registerStudentByAdmin = async (payload) => {
  if (payload.role && payload.role === 'ADMIN') {
    throw new ApiError(403, 'Admin registration via this endpoint is disabled.');
  }

  const existing = await User.findOne({ email: payload.email.toLowerCase() });
  if (existing) {
    throw new ApiError(409, 'An account with this email already exists.');
  }

  let departmentId = payload.department;
  let courseId = payload.course;

  if (!departmentId) {
    const defaultDept = await Department.findOne({ status: 'ACTIVE' });
    if (!defaultDept) {
      throw new ApiError(400, 'No active department available for enrollment.');
    }
    departmentId = defaultDept._id;
  }

  if (!courseId) {
    const defaultCourse = await Course.findOne({ department: departmentId, status: 'ACTIVE' });
    if (!defaultCourse) {
      throw new ApiError(400, 'No active course available for the selected department.');
    }
    courseId = defaultCourse._id;
  }

  const user = await User.create({
    name: payload.name,
    email: payload.email,
    password: payload.password,
    phone: payload.phone || '',
    role: 'STUDENT',
  });

  const count = await Student.countDocuments();
  const studentId = `STU${new Date().getFullYear()}${String(count + 1).padStart(4, '0')}`;

  try {
    await Student.create({
      user: user._id,
      studentId,
      department: departmentId,
      course: courseId,
      semester: 1,
      batch: payload.batch || `${new Date().getFullYear()}-${new Date().getFullYear() + 4}`,
    });
  } catch (err) {
    await User.findByIdAndDelete(user._id);
    throw err;
  }

  const sanitizedUser = user.toJSON();
  const { profile } = await getUserProfileBundle(sanitizedUser);

  return { user: sanitizedUser, profile };
};
