import { env } from '../config/env.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendResponse } from '../utils/ApiResponse.js';
import { ApiError } from '../utils/ApiError.js';
import { User } from '../models/User.js';
import {
  loginUser,
  refreshUserSession,
  registerStudentByAdmin,
  getUserProfileBundle,
} from '../services/authService.js';

const REFRESH_COOKIE_NAME = 'edumanage_refresh_token';

const getRefreshCookieOptions = () => {
  const isProd = env.nodeEnv === 'production';
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/api/auth',
  };
};

export const login = asyncHandler(async (req, res) => {
  const { accessToken, refreshToken, user, profile } = await loginUser(req.body);
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, getRefreshCookieOptions());
  sendResponse(res, 200, 'Login successful', {
    accessToken,
    token: accessToken,
    user,
    profile,
  });
});

export const refresh = asyncHandler(async (req, res) => {
  const incomingToken = req.cookies?.[REFRESH_COOKIE_NAME];
  const { accessToken, refreshToken, user, profile } = await refreshUserSession(incomingToken);
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, getRefreshCookieOptions());
  sendResponse(res, 200, 'Session refreshed', {
    accessToken,
    token: accessToken,
    user,
    profile,
  });
});

export const logout = asyncHandler(async (_req, res) => {
  const isProd = env.nodeEnv === 'production';
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    path: '/api/auth',
  });
  sendResponse(res, 200, 'Logged out successfully');
});

export const register = asyncHandler(async (req, res) => {
  const result = await registerStudentByAdmin(req.body);
  sendResponse(res, 201, 'Student account provisioned successfully', result);
});

export const getMe = asyncHandler(async (req, res) => {
  const bundle = await getUserProfileBundle(req.user.toJSON());
  sendResponse(res, 200, 'Profile fetched successfully', bundle);
});

export const updateProfile = asyncHandler(async (req, res) => {
  const allowedFields = {};
  if (req.body.name !== undefined) allowedFields.name = req.body.name;
  if (req.body.phone !== undefined) allowedFields.phone = req.body.phone;
  if (req.body.avatar !== undefined) allowedFields.avatar = req.body.avatar;
  if (req.body.notificationPreferences !== undefined) {
    allowedFields.notificationPreferences = {
      ...req.user.notificationPreferences?.toObject?.(),
      ...req.body.notificationPreferences,
    };
  }

  const updated = await User.findByIdAndUpdate(req.user._id, allowedFields, {
    new: true,
    runValidators: true,
  });

  const bundle = await getUserProfileBundle(updated.toJSON());
  sendResponse(res, 200, 'Profile updated successfully', bundle);
});

export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const user = await User.findById(req.user._id).select('+password');
  if (!user) {
    throw new ApiError(404, 'User not found');
  }

  const isMatch = await user.comparePassword(currentPassword);
  if (!isMatch) {
    throw new ApiError(400, 'Current password is incorrect');
  }

  user.password = newPassword;
  await user.save();

  sendResponse(res, 200, 'Password changed successfully');
});
