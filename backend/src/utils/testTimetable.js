import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import app from '../app.js';
import { seedDatabase } from './seed.js';

const PORT = 5059;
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

const run = async () => {
  await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/edumanage_timetable_test');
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

    const [subRes, facRes] = await Promise.all([
      request('/subjects?all=true', { token: adminToken }),
      request('/faculty?all=true', { token: adminToken }),
    ]);

    const primarySub = subRes.data.data[0];
    const secondarySub = subRes.data.data[1] || primarySub;
    const facultyA = facRes.data.data[0];
    const facultyB = facRes.data.data[1] || facultyA;

    assert.ok(primarySub);
    assert.ok(facultyA);

    const basePayload = {
      departmentId: primarySub.department._id || primarySub.department,
      courseId: primarySub.course._id || primarySub.course,
      semester: primarySub.semester,
      section: 'B',
      subjectId: primarySub._id,
      facultyId: facultyA._id,
      dayOfWeek: 'SATURDAY',
      startTime: '14:00',
      endTime: '15:00',
      roomNumber: 'LAB-301',
    };

    // 1. Faculty and Student cannot create timetable slots (403)
    const [facCreateAttempt, stuCreateAttempt] = await Promise.all([
      request('/timetable', { method: 'POST', token: facToken, body: basePayload }),
      request('/timetable', { method: 'POST', token: stuToken, body: basePayload }),
    ]);
    assert.equal(facCreateAttempt.status, 403);
    assert.equal(stuCreateAttempt.status, 403);

    // 2. Invalid start/end times rejected (400)
    const badTime = await request('/timetable', {
      method: 'POST',
      token: adminToken,
      body: { ...basePayload, startTime: '15:00', endTime: '14:00' },
    });
    assert.equal(badTime.status, 400);

    // 3. Admin creates valid slot (201)
    const createdRes = await request('/timetable', {
      method: 'POST',
      token: adminToken,
      body: basePayload,
    });
    assert.equal(createdRes.status, 201);
    const slotId = createdRes.data.data._id;

    // 4. Duplicate entry blocked (409)
    const dupRes = await request('/timetable', {
      method: 'POST',
      token: adminToken,
      body: basePayload,
    });
    assert.equal(dupRes.status, 409);

    // 5. Faculty double booking blocked (409)
    const facConflict = await request('/timetable', {
      method: 'POST',
      token: adminToken,
      body: {
        ...basePayload,
        section: 'C',
        subjectId: secondarySub._id,
        roomNumber: 'LAB-302',
        startTime: '14:30',
        endTime: '15:30',
      },
    });
    assert.equal(facConflict.status, 409);

    // 6. Room double booking blocked (409)
    if (String(facultyB._id) !== String(facultyA._id)) {
      const roomConflict = await request('/timetable', {
        method: 'POST',
        token: adminToken,
        body: {
          ...basePayload,
          section: 'C',
          facultyId: facultyB._id,
          subjectId: secondarySub._id,
          startTime: '14:15',
          endTime: '15:15',
        },
      });
      assert.equal(roomConflict.status, 409);

      // 7. Same section overlapping class blocked (409)
      const sectionConflict = await request('/timetable', {
        method: 'POST',
        token: adminToken,
        body: {
          ...basePayload,
          facultyId: facultyB._id,
          subjectId: secondarySub._id,
          roomNumber: 'LAB-305',
          startTime: '14:15',
          endTime: '15:15',
        },
      });
      assert.equal(sectionConflict.status, 409);
    }

    // 8. Admin edits slot cleanly (200)
    const updatedRes = await request(`/timetable/${slotId}`, {
      method: 'PUT',
      token: adminToken,
      body: { roomNumber: 'LAB-309', startTime: '15:00', endTime: '16:00' },
    });
    assert.equal(updatedRes.status, 200);
    assert.equal(updatedRes.data.data.roomNumber, 'LAB-309');

    // 9. Admin, Faculty, Student can fetch weekly & today timetables
    const [adminList, facList, stuList, stuToday] = await Promise.all([
      request(`/timetable?departmentId=${basePayload.departmentId}`, { token: adminToken }),
      request('/timetable', { token: facToken }),
      request('/timetable', { token: stuToken }),
      request('/timetable/today', { token: stuToken }),
    ]);
    assert.equal(adminList.status, 200);
    assert.equal(facList.status, 200);
    assert.equal(stuList.status, 200);
    assert.equal(stuToday.status, 200);

    // 10. Admin deletes slot (200)
    const delRes = await request(`/timetable/${slotId}`, {
      method: 'DELETE',
      token: adminToken,
    });
    assert.equal(delRes.status, 200);

    console.log('ALL TIMETABLE MANAGEMENT TESTS PASSED!');
  } finally {
    server.close();
    await mongoose.connection.close();
  }
};

run().catch((err) => {
  console.error('TIMETABLE TEST FAILED:', err);
  process.exit(1);
});
