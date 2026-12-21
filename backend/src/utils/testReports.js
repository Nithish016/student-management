import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import app from '../app.js';
import { seedDatabase } from './seed.js';

const PORT = 5065;
const BASE = `http://127.0.0.1:${PORT}/api`;

const request = async (path, { method = 'GET', token = null, body = null, binary = false } = {}) => {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (binary && res.status === 200) {
    return { status: res.status, data: Buffer.from(await res.arrayBuffer()) };
  }
  return { status: res.status, data: await res.json() };
};

const run = async () => {
  await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/edumanage_reports_test');
  await seedDatabase();
  const server = app.listen(PORT);

  try {
    const [adminLogin, facLogin, stuLogin] = await Promise.all([
      request('/auth/login', {
        method: 'POST',
        body: { email: 'admin@edumanage.edu', password: 'Password@123' },
      }),
      request('/auth/login', {
        method: 'POST',
        body: { email: 'faculty@edumanage.edu', password: 'Password@123' },
      }),
      request('/auth/login', {
        method: 'POST',
        body: { email: 'student@edumanage.edu', password: 'Password@123' },
      }),
    ]);

    const adminToken = adminLogin.data.data.token;
    const facToken = facLogin.data.data.token;
    const stuToken = stuLogin.data.data.token;

    // 1. Admin downloads all 6 institutional PDF reports
    const adminPaths = [
      '/reports/admin/students/pdf',
      '/reports/admin/faculty/pdf',
      '/reports/admin/departments/pdf',
      '/reports/admin/attendance/pdf',
      '/reports/admin/fees/pdf',
      '/reports/admin/enrollment/pdf',
    ];
    for (const p of adminPaths) {
      const res = await request(p, { token: adminToken, binary: true });
      assert.equal(res.status, 200, `Expected 200 for ${p}`);
      assert.equal(res.data.subarray(0, 5).toString(), '%PDF-', `Valid PDF expected for ${p}`);
    }

    // 2. Faculty downloads authorized class reports & is blocked from Admin reports / unassigned subjects
    const facPaths = [
      '/reports/faculty/attendance/pdf',
      '/reports/faculty/performance/pdf',
      '/reports/faculty/assignments/pdf',
    ];
    for (const p of facPaths) {
      const res = await request(p, { token: facToken, binary: true });
      assert.equal(res.status, 200);
      assert.equal(res.data.subarray(0, 5).toString(), '%PDF-');
    }

    const facBlockedAdmin = await request('/reports/admin/fees/pdf', { token: facToken });
    assert.equal(facBlockedAdmin.status, 403);

    const allSubjects = await request('/subjects?all=true', { token: adminToken });
    const facSubjects = await request('/subjects?mine=true', { token: facToken });
    const facSubIds = new Set(facSubjects.data.data.map((s) => String(s._id)));
    const otherSubject = allSubjects.data.data.find((s) => !facSubIds.has(String(s._id)));
    if (otherSubject) {
      const facBlockedUnassigned = await request(
        `/reports/faculty/performance/pdf?subjectId=${otherSubject._id}`,
        { token: facToken }
      );
      assert.equal(facBlockedUnassigned.status, 403);
    }

    // 3. Student downloads personal 4 PDFs & is blocked from Admin/Faculty or another studentId
    const stuPaths = [
      '/reports/student/academic/pdf',
      '/reports/student/attendance/pdf',
      '/reports/student/marksheet/pdf',
      '/reports/student/fees/pdf',
    ];
    for (const p of stuPaths) {
      const res = await request(p, { token: stuToken, binary: true });
      assert.equal(res.status, 200);
      assert.equal(res.data.subarray(0, 5).toString(), '%PDF-');
    }

    const [stuBlockedAdmin, stuBlockedFac, stuBlockedOther] = await Promise.all([
      request('/reports/admin/students/pdf', { token: stuToken }),
      request('/reports/faculty/attendance/pdf', { token: stuToken }),
      request('/reports/student/academic/pdf?studentId=507f1f77bcf86cd799439011', { token: stuToken }),
    ]);
    assert.equal(stuBlockedAdmin.status, 403);
    assert.equal(stuBlockedFac.status, 403);
    assert.equal(stuBlockedOther.status, 403);

    console.log('ALL PDF REPORT & SECURITY TESTS PASSED!');
  } finally {
    server.close();
    await mongoose.connection.close();
  }
};

run().catch((err) => {
  console.error('REPORTS TEST FAILED:', err);
  process.exit(1);
});
