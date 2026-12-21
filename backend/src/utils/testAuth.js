import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import app from '../app.js';
import { seedDatabase } from './seed.js';
import { User } from '../models/User.js';

const PORT = 5056;
const BASE = `http://127.0.0.1:${PORT}/api`;

const request = async (path, { method = 'GET', token = null, cookie = null, body = null } = {}) => {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  const setCookie = res.headers.get('set-cookie');
  return { status: res.status, data, setCookie };
};

const runAuthTests = async () => {
  const mongoUri = process.env.DATABASE_URL || 'mongodb://127.0.0.1:27017';
  await mongoose.connect(mongoUri, { dbName: 'edumanage_auth_test' });
  await seedDatabase();

  const server = app.listen(PORT);
  try {
    // 1. Public registration must be blocked (401 unauthenticated, 403 for non-Admin, 403 for Admin trying to create ADMIN)
    const publicReg = await request('/auth/register', {
      method: 'POST',
      body: { name: 'Hacker', email: 'hack@edumanage.edu', password: 'Password@123' },
    });
    assert.equal(publicReg.status, 401);

    // 2. Role logins: Admin, Faculty, Student -> verify accessToken + HttpOnly refresh cookie + no passwordHash
    const adminLogin = await request('/auth/login', {
      method: 'POST',
      body: { email: 'admin@edumanage.edu', password: 'Password@123' },
    });
    assert.equal(adminLogin.status, 200);
    assert.equal(adminLogin.data.data.user.role, 'ADMIN');
    assert.equal(adminLogin.data.data.user.password, undefined);
    assert.equal(adminLogin.data.data.user.passwordHash, undefined);
    assert.equal(adminLogin.data.data.refreshToken, undefined, 'Refresh token must only be in HttpOnly cookie');
    assert.ok(adminLogin.setCookie?.includes('edumanage_refresh_token='));
    assert.ok(adminLogin.setCookie?.includes('HttpOnly'));
    const adminToken = adminLogin.data.data.accessToken;
    const adminCookie = adminLogin.setCookie.split(';')[0];

    const facultyLogin = await request('/auth/login', {
      method: 'POST',
      body: { email: 'faculty@edumanage.edu', password: 'Password@123' },
    });
    assert.equal(facultyLogin.status, 200);
    assert.equal(facultyLogin.data.data.user.role, 'FACULTY');
    const facultyToken = facultyLogin.data.data.accessToken;

    const studentLogin = await request('/auth/login', {
      method: 'POST',
      body: { email: 'student@edumanage.edu', password: 'Password@123' },
    });
    assert.equal(studentLogin.status, 200);
    assert.equal(studentLogin.data.data.user.role, 'STUDENT');
    const studentToken = studentLogin.data.data.accessToken;

    // 3. Refresh token flow via HttpOnly cookie
    const noCookieRefresh = await request('/auth/refresh', { method: 'POST' });
    assert.equal(noCookieRefresh.status, 401);

    const okRefresh = await request('/auth/refresh', { method: 'POST', cookie: adminCookie });
    assert.equal(okRefresh.status, 200);
    assert.ok(okRefresh.data.data.accessToken);
    assert.equal(okRefresh.data.data.user.email, 'admin@edumanage.edu');

    // 4. Student & Faculty cannot call Admin-only /auth/register; Admin can provision Student (but not ADMIN)
    assert.equal(
      (await request('/auth/register', {
        method: 'POST',
        token: studentToken,
        body: { name: 'Stu', email: 's@edumanage.edu', password: 'Password@123' },
      })).status,
      403
    );
    assert.equal(
      (await request('/auth/register', {
        method: 'POST',
        token: facultyToken,
        body: { name: 'Fac', email: 'f@edumanage.edu', password: 'Password@123' },
      })).status,
      403
    );

    const regEmail = 'provisioned.student@edumanage.edu';
    const adminCreateStu = await request('/auth/register', {
      method: 'POST',
      token: adminToken,
      body: { name: 'Elena Gilbert', email: regEmail, password: 'MySecretPassword1!' },
    });
    assert.equal(adminCreateStu.status, 201);
    const dbUser = await User.findOne({ email: regEmail }).select('+password');
    assert.ok(dbUser.password.startsWith('$2'));

    // 5. Role-Based Authorization Matrix
    // Student cannot access Faculty or Admin APIs
    assert.equal((await request('/analytics/admin-dashboard', { token: studentToken })).status, 403);
    assert.equal((await request('/analytics/faculty-dashboard', { token: studentToken })).status, 403);
    assert.equal((await request('/students', { token: studentToken })).status, 403);
    assert.equal((await request('/fees/analytics', { token: studentToken })).status, 403);
    assert.equal((await request('/departments', { method: 'POST', token: studentToken, body: { name: 'X', code: 'X' } })).status, 403);

    // Faculty cannot access Admin-only APIs
    assert.equal((await request('/analytics/admin-dashboard', { token: facultyToken })).status, 403);
    assert.equal((await request('/analytics/student-dashboard', { token: facultyToken })).status, 403);
    assert.equal((await request('/departments', { method: 'POST', token: facultyToken, body: { name: 'X', code: 'X' } })).status, 403);
    assert.equal((await request('/courses', { method: 'POST', token: facultyToken, body: { name: 'X', code: 'X', department: 'x' } })).status, 403);
    assert.equal((await request('/students', { method: 'POST', token: facultyToken, body: {} })).status, 403);
    assert.equal((await request('/faculty', { method: 'POST', token: facultyToken, body: {} })).status, 403);
    assert.equal((await request('/fees/analytics', { token: facultyToken })).status, 403);

    // Admin allowed on Admin APIs
    assert.equal((await request('/analytics/admin-dashboard', { token: adminToken })).status, 200);
    assert.equal((await request('/fees/analytics', { token: adminToken })).status, 200);

    // 6. Password change & login with new password
    const newStuLogin = await request('/auth/login', {
      method: 'POST',
      body: { email: regEmail, password: 'MySecretPassword1!' },
    });
    const newStuToken = newStuLogin.data.data.accessToken;

    assert.equal(
      (await request('/auth/change-password', {
        method: 'PUT',
        token: newStuToken,
        body: { currentPassword: 'MySecretPassword1!', newPassword: 'NewPassword99!' },
      })).status,
      200
    );
    assert.equal(
      (await request('/auth/login', {
        method: 'POST',
        body: { email: regEmail, password: 'MySecretPassword1!' },
      })).status,
      401
    );
    assert.equal(
      (await request('/auth/login', {
        method: 'POST',
        body: { email: regEmail, password: 'NewPassword99!' },
      })).status,
      200
    );

    // 7. Logout clears HttpOnly cookie
    const logoutRes = await request('/auth/logout', { method: 'POST', cookie: adminCookie });
    assert.equal(logoutRes.status, 200);
    assert.ok(logoutRes.setCookie?.includes('edumanage_refresh_token=;'));

    // 8. Login attempt rate limiter (10 failed attempts -> 11th returns 429)
    for (let i = 0; i < 10; i++) {
      const r = await request('/auth/login', {
        method: 'POST',
        body: { email: 'ratelimit@edumanage.edu', password: 'WrongPassword123' },
      });
      assert.equal(r.status, 401);
    }
    const rateLimited = await request('/auth/login', {
      method: 'POST',
      body: { email: 'ratelimit@edumanage.edu', password: 'WrongPassword123' },
    });
    assert.equal(rateLimited.status, 429);

    console.log('ALL AUTHENTICATION, REFRESH COOKIE, RATE LIMIT & RBAC TESTS PASSED!');
  } finally {
    server.close();
    await mongoose.connection.close();
  }
};

runAuthTests().catch((err) => {
  console.error('AUTH TEST FAILED:', err);
  process.exit(1);
});
