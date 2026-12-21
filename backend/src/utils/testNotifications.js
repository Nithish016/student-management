import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import nodemailer from 'nodemailer';
import app from '../app.js';
import { seedDatabase } from './seed.js';
import { buildEduManageEmailTemplate } from '../services/emailTemplates.js';
import { sendTemplatedEmail, clearEmailDedupeCache } from '../services/emailService.js';

const PORT = 5064;
const BASE = `http://127.0.0.1:${PORT}/api`;

const request = async (path, { method = 'GET', token = null, body = null } = {}) => {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json() };
};

const run = async () => {
  await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/edumanage_notifications_test');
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

    const [deptRes, subRes] = await Promise.all([
      request('/departments?all=true', { token: adminToken }),
      request('/subjects?mine=true', { token: facToken }),
    ]);

    const deptId = deptRes.data.data[0]._id;
    const facCourseId = subRes.data.data[0].course._id || subRes.data.data[0].course;

    // 1. Admin targets specific department
    const deptAnnounce = await request('/notifications', {
      method: 'POST',
      token: adminToken,
      body: {
        title: 'Department Research Symposium',
        message: 'Mandatory orientation at 3 PM in Auditorium A.',
        category: 'GENERAL',
        type: 'INFO',
        targetRole: 'DEPARTMENT',
        targetDepartment: deptId,
        sendEmail: false,
      },
    });
    assert.equal(deptAnnounce.status, 201);

    // 2. Faculty cannot broadcast to ALL (403), but CAN notify assigned class
    const facForbidden = await request('/notifications', {
      method: 'POST',
      token: facToken,
      body: {
        title: 'Global notice',
        message: 'Should fail for faculty',
        targetRole: 'ALL',
      },
    });
    assert.equal(facForbidden.status, 403);

    const facClassNotice = await request('/notifications', {
      method: 'POST',
      token: facToken,
      body: {
        title: 'Lab Submission Reminder',
        message: 'Bring printed algorithm analysis tomorrow.',
        category: 'ASSIGNMENT',
        type: 'WARNING',
        targetRole: 'CLASS',
        targetCourse: facCourseId,
        targetSemester: subRes.data.data[0].semester,
        sendEmail: false,
      },
    });
    assert.equal(facClassNotice.status, 201);

    // 3. Student filters notifications by category and marks as read
    const stuNotifs = await request('/notifications?category=ASSIGNMENT', { token: stuToken });
    assert.equal(stuNotifs.status, 200);
    assert.ok(stuNotifs.data.data.length > 0);
    const targetId = stuNotifs.data.data[0]._id;

    const markOne = await request(`/notifications/${targetId}/read`, {
      method: 'PATCH',
      token: stuToken,
    });
    assert.equal(markOne.status, 200);

    // 4. Development Nodemailer email template + deduplication verification
    clearEmailDedupeCache();
    const jsonTransport = nodemailer.createTransport({ jsonTransport: true });
    const tpl = buildEduManageEmailTemplate({
      category: 'TIMETABLE',
      title: 'Room Changed to CS-204',
      message: 'CS301 lecture moved to CS-204.',
      details: [{ label: 'Room', value: 'CS-204' }],
      actionUrl: '/student/timetable',
    });

    const firstSend = await sendTemplatedEmail({
      recipients: ['student@edumanage.edu', 'STUDENT@edumanage.edu'],
      ...tpl,
      dedupeKey: 'test:timetable:cs204',
      transporterOverride: jsonTransport,
    });
    assert.equal(firstSend.status, 'SENT');
    assert.equal(firstSend.sentCount, 1);

    const duplicateSend = await sendTemplatedEmail({
      recipients: ['student@edumanage.edu'],
      ...tpl,
      dedupeKey: 'test:timetable:cs204',
      transporterOverride: jsonTransport,
    });
    assert.equal(duplicateSend.status, 'SKIPPED');
    assert.equal(duplicateSend.sentCount, 0);

    console.log('ALL NOTIFICATION & EMAIL WORKFLOW TESTS PASSED!');
  } finally {
    server.close();
    await mongoose.connection.close();
  }
};

run().catch((err) => {
  console.error('NOTIFICATIONS TEST FAILED:', err);
  process.exit(1);
});
