import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { signAccessToken, signRefreshToken } from '../services/authService.js';
import { authorize } from '../middleware/authMiddleware.js';
import { User } from '../models/User.js';

const mockNext = () => {
  let captured = null;
  const fn = (err) => {
    captured = err || null;
  };
  fn.getError = () => captured;
  return fn;
};

const runUnitAuthTests = async () => {
  // 1. Short-lived access token & refresh token signing
  const adminUser = { _id: '65a000000000000000000001', role: 'ADMIN' };
  const facultyUser = { _id: '65a000000000000000000002', role: 'FACULTY' };
  const studentUser = { _id: '65a000000000000000000003', role: 'STUDENT' };

  const accessToken = signAccessToken(adminUser);
  const refreshToken = signRefreshToken(adminUser);

  const decodedAccess = jwt.verify(accessToken, env.jwtSecret);
  assert.equal(decodedAccess.type, 'access');
  assert.equal(decodedAccess.role, 'ADMIN');
  assert.ok(decodedAccess.exp - decodedAccess.iat <= 15 * 60 + 5, 'Access token should be short-lived (<=15m)');

  const decodedRefresh = jwt.verify(refreshToken, env.jwtRefreshSecret);
  assert.equal(decodedRefresh.type, 'refresh');
  assert.ok(decodedRefresh.exp - decodedRefresh.iat > 15 * 60, 'Refresh token should outlive access token');

  // 2. Bcrypt password hashing & comparison
  const salt = await bcrypt.genSalt(10);
  const hash = await bcrypt.hash('Password@123', salt);
  assert.ok(hash.startsWith('$2'));
  assert.equal(await bcrypt.compare('Password@123', hash), true);
  assert.equal(await bcrypt.compare('WrongPassword', hash), false);

  // Ensure User.toJSON never exposes passwordHash
  const userModelDoc = new User({
    name: 'RBAC User',
    email: 'rbac@edumanage.edu',
    passwordHash: hash,
    role: 'STUDENT',
  });
  const json = userModelDoc.toJSON();
  assert.equal(json.password, undefined);
  assert.equal(json.passwordHash, undefined);

  // 3. Role-based authorization middleware matrix for ADMIN, FACULTY, STUDENT
  const adminOnly = authorize('ADMIN');
  const facultyOrAdmin = authorize('ADMIN', 'FACULTY');
  const studentOnly = authorize('STUDENT');

  // Student denied on Faculty & Admin middlewares
  const n1 = mockNext();
  adminOnly({ user: studentUser }, {}, n1);
  assert.equal(n1.getError()?.statusCode, 403);

  const n2 = mockNext();
  facultyOrAdmin({ user: studentUser }, {}, n2);
  assert.equal(n2.getError()?.statusCode, 403);

  const n3 = mockNext();
  studentOnly({ user: studentUser }, {}, n3);
  assert.equal(n3.getError(), null);

  // Faculty allowed on facultyOrAdmin, denied on adminOnly & studentOnly
  const n4 = mockNext();
  adminOnly({ user: facultyUser }, {}, n4);
  assert.equal(n4.getError()?.statusCode, 403);

  const n5 = mockNext();
  facultyOrAdmin({ user: facultyUser }, {}, n5);
  assert.equal(n5.getError(), null);

  const n6 = mockNext();
  studentOnly({ user: facultyUser }, {}, n6);
  assert.equal(n6.getError()?.statusCode, 403);

  // Admin allowed on adminOnly & facultyOrAdmin
  const n7 = mockNext();
  adminOnly({ user: adminUser }, {}, n7);
  assert.equal(n7.getError(), null);

  const n8 = mockNext();
  facultyOrAdmin({ user: adminUser }, {}, n8);
  assert.equal(n8.getError(), null);

  console.log('ALL AUTHENTICATION UNIT & RBAC AUTHORIZATION MATRIX TESTS PASSED!');
};

runUnitAuthTests().catch((err) => {
  console.error('UNIT AUTH TEST FAILED:', err);
  process.exit(1);
});
