import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import app from '../app.js';
import { seedDatabase } from './seed.js';

const PORT = 5055;
const BASE = `http://127.0.0.1:${PORT}/api`;

const request = async (path, { method = 'GET', token = null, body = null } = {}) => {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  return { status: res.status, data };
};

const runTests = async () => {
  const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/edumanage_test';
  await mongoose.connect(mongoUri);
  await seedDatabase();

  const server = app.listen(PORT);
  try {
    // 1. Health check
    const health = await request('/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.success, true);

    // 2. Login as Admin, Faculty, Student
    const adminLogin = await request('/auth/login', {
      method: 'POST',
      body: { email: 'admin@edumanage.edu', password: 'Password@123' },
    });
    assert.equal(adminLogin.status, 200);
    const adminToken = adminLogin.data.data.token;
    assert.ok(adminToken);

    const facultyLogin = await request('/auth/login', {
      method: 'POST',
      body: { email: 'faculty@edumanage.edu', password: 'Password@123' },
    });
    assert.equal(facultyLogin.status, 200);
    const facultyToken = facultyLogin.data.data.token;

    const studentLogin = await request('/auth/login', {
      method: 'POST',
      body: { email: 'student@edumanage.edu', password: 'Password@123' },
    });
    assert.equal(studentLogin.status, 200);
    const studentToken = studentLogin.data.data.token;

    // 3. RBAC enforcement checks
    const unauth = await request('/students');
    assert.equal(unauth.status, 401);

    const studentAccessingStudentsList = await request('/students', { token: studentToken });
    assert.equal(studentAccessingStudentsList.status, 403);

    const facultyCreatingDept = await request('/departments', {
      method: 'POST',
      token: facultyToken,
      body: { name: 'Physics', code: 'PHY' },
    });
    assert.equal(facultyCreatingDept.status, 403);

    // 4. Dashboards for all 3 roles
    const [adminDash, facultyDash, studentDash] = await Promise.all([
      request('/analytics/admin-dashboard', { token: adminToken }),
      request('/analytics/faculty-dashboard', { token: facultyToken }),
      request('/analytics/student-dashboard', { token: studentToken }),
    ]);
    assert.equal(adminDash.status, 200);
    assert.ok(adminDash.data.data.kpis.totalStudents >= 8);
    assert.equal(facultyDash.status, 200);
    assert.ok(facultyDash.data.data.assignedSubjects.length >= 1);
    assert.equal(studentDash.status, 200);
    assert.ok(studentDash.data.data.kpis.attendancePercentage > 0);

    // 5. Department -> Course -> Subject -> Student CRUD
    const deptCreate = await request('/departments', {
      method: 'POST',
      token: adminToken,
      body: { name: 'Civil Engineering', code: 'CIV', establishedYear: 2015 },
    });
    assert.equal(deptCreate.status, 201);
    const newDeptId = deptCreate.data.data._id;

    const deptUpdate = await request(`/departments/${newDeptId}`, {
      method: 'PUT',
      token: adminToken,
      body: { description: 'Structural & Environmental Engineering' },
    });
    assert.equal(deptUpdate.status, 200);

    const deptDelete = await request(`/departments/${newDeptId}`, {
      method: 'DELETE',
      token: adminToken,
    });
    assert.equal(deptDelete.status, 200);

    // 6. Bulk Attendance & Summary
    const subjectsRes = await request('/subjects?mine=true', { token: facultyToken });
    assert.equal(subjectsRes.status, 200);
    const facSubject = subjectsRes.data.data[0];

    const studentsRes = await request('/students', { token: facultyToken });
    assert.equal(studentsRes.status, 200);
    const firstStu = studentsRes.data.data[0];

    const bulkAtt = await request('/attendance/bulk', {
      method: 'POST',
      token: facultyToken,
      body: {
        subject: facSubject._id,
        course: facSubject.course._id,
        date: new Date().toISOString().split('T')[0],
        records: [{ student: firstStu._id, status: 'PRESENT', remarks: 'API Test' }],
      },
    });
    assert.equal(bulkAtt.status, 200);

    // 7. Fee management: student cannot bypass payment gateway; admin records verified payment & generates receipt
    const stuFees = await request('/fees', { token: studentToken });
    assert.equal(stuFees.status, 200);
    const partialFee = stuFees.data.data.find((f) => f.status !== 'PAID');
    assert.ok(partialFee);

    const stuPayAttempt = await request(`/fees/${partialFee._id}/pay`, {
      method: 'POST',
      token: studentToken,
      body: { amount: 50, method: 'UPI', transactionId: 'FAKE-SELF-PAY' },
    });
    assert.equal(stuPayAttempt.status, 403);

    const payRes = await request(`/fees/${partialFee._id}/pay`, {
      method: 'POST',
      token: adminToken,
      body: { amount: 50, method: 'BANK_TRANSFER', transactionId: 'NEFT-TEST-001', remarks: 'Verified bank transfer' },
    });
    assert.equal(payRes.status, 200);
    assert.equal(payRes.data.data.paidAmount, partialFee.paidAmount + 50);

    const latestPayment = payRes.data.data.payments[payRes.data.data.payments.length - 1];
    const receiptRes = await request(`/fees/${partialFee._id}/receipt/${latestPayment._id}`, { token: studentToken });
    assert.equal(receiptRes.status, 200);
    assert.equal(receiptRes.data.data.payment.verificationSource, 'MANUAL_ADMIN_ENTRY');

    const feeAnalyticsRes = await request('/fees/analytics', { token: adminToken });
    assert.equal(feeAnalyticsRes.status, 200);
    assert.ok(feeAnalyticsRes.data.data.studentLedger.length > 0);

    const structRes = await request('/fees/structures', { token: adminToken });
    assert.equal(structRes.status, 200);
    assert.ok(structRes.data.data.length > 0);

    // 8. Notifications CRUD & read tracking
    const notifCreate = await request('/notifications', {
      method: 'POST',
      token: adminToken,
      body: {
        title: 'E2E Test Notice',
        message: 'Testing notification persistence',
        type: 'INFO',
        targetRole: 'ALL',
      },
    });
    assert.equal(notifCreate.status, 201);
    const createdNotifId = notifCreate.data.data._id;

    const notifRes = await request('/notifications', { token: studentToken });
    assert.equal(notifRes.status, 200);
    assert.ok(notifRes.data.data.length > 0);

    const markReadRes = await request(`/notifications/${createdNotifId}/read`, {
      method: 'PATCH',
      token: studentToken,
    });
    assert.equal(markReadRes.status, 200);

    const markAllRes = await request('/notifications/read-all', {
      method: 'PATCH',
      token: studentToken,
    });
    assert.equal(markAllRes.status, 200);

    const delNotifRes = await request(`/notifications/${createdNotifId}`, {
      method: 'DELETE',
      token: adminToken,
    });
    assert.equal(delNotifRes.status, 200);

    // 9. Course, Subject, and FeeStructure CRUD + Validation & Error Handling
    const depts = await request('/departments?all=true', { token: adminToken });
    const cseDept = depts.data.data.find((d) => d.code === 'CSE');

    const crsCreate = await request('/courses', {
      method: 'POST',
      token: adminToken,
      body: {
        name: 'B.Sc Data Science',
        code: 'BSDS',
        department: cseDept._id,
        durationYears: 3,
        totalSemesters: 6,
        credits: 120,
      },
    });
    assert.equal(crsCreate.status, 201);
    const newCourseId = crsCreate.data.data._id;

    const subCreate = await request('/subjects', {
      method: 'POST',
      token: adminToken,
      body: {
        name: 'Statistical Inference',
        code: 'DS201',
        course: newCourseId,
        department: cseDept._id,
        semester: 2,
        credits: 4,
      },
    });
    assert.equal(subCreate.status, 201);
    const newSubId = subCreate.data.data._id;

    assert.equal((await request(`/subjects/${newSubId}`, { method: 'DELETE', token: adminToken })).status, 200);
    assert.equal((await request(`/courses/${newCourseId}`, { method: 'DELETE', token: adminToken })).status, 200);

    const fsCreate = await request('/fees/structures', {
      method: 'POST',
      token: adminToken,
      body: {
        title: 'Test Library Fee Structure',
        department: cseDept._id,
        course: (await request('/courses?all=true', { token: adminToken })).data.data[0]._id,
        semester: 3,
        academicYear: '2026-2027',
        feeType: 'LIBRARY',
        amount: 150,
        dueDate: new Date(Date.now() + 7 * 86400000).toISOString(),
      },
    });
    assert.equal(fsCreate.status, 201);
    const fsId = fsCreate.data.data._id;
    assert.equal((await request(`/fees/structures/${fsId}`, { method: 'DELETE', token: adminToken })).status, 200);

    // 10. Validation, CastError, and 404 checks
    const invalidPayload = await request('/departments', {
      method: 'POST',
      token: adminToken,
      body: { name: 'A', code: '' },
    });
    assert.equal(invalidPayload.status, 400);

    const invalidObjectId = await request('/students/not-a-valid-object-id', { token: adminToken });
    assert.equal(invalidObjectId.status, 400);

    const notFoundRoute = await request('/nonexistent-endpoint', { token: adminToken });
    assert.equal(notFoundRoute.status, 404);

    // 11. Reports & Analytics (verify facultyCount > 0 lookup fix)
    const reportsRes = await request('/analytics/reports', { token: adminToken });
    assert.equal(reportsRes.status, 200);
    const cseReport = reportsRes.data.data.departmentStats.find((d) => d.code === 'CSE');
    assert.ok(cseReport && cseReport.facultyCount > 0, 'CSE facultyCount must be > 0 in reports');

    console.log('ALL BACKEND API INTEGRATION TESTS PASSED!');
  } finally {
    server.close();
    await mongoose.connection.close();
  }
};

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
