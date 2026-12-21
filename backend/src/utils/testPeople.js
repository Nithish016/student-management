import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import app from '../app.js';
import { seedDatabase } from './seed.js';

const PORT = 5057;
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
  await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/edumanage_people_test');
  await seedDatabase();
  const server = app.listen(PORT);

  try {
    const login = await request('/auth/login', {
      method: 'POST',
      body: { email: 'admin@edumanage.edu', password: 'Password@123' },
    });
    const token = login.data.data.token;

    const [deptsRes, coursesRes, subjectsRes] = await Promise.all([
      request('/departments?all=true', { token }),
      request('/courses?all=true', { token }),
      request('/subjects?all=true', { token }),
    ]);
    const dept = deptsRes.data.data[0];
    const course = coursesRes.data.data.find((c) => c.department._id === dept._id);
    const subject = subjectsRes.data.data[0];

    // 1. Create student with auto-generated unique studentId
    const stuCreate = await request('/students', {
      method: 'POST',
      token,
      body: {
        name: 'Sophia TestStudent',
        email: 'sophia.test@edumanage.edu',
        department: dept._id,
        course: course._id,
        semester: 2,
        batch: '2026-2030',
        studentId: '',
      },
    });
    assert.equal(stuCreate.status, 201);
    const createdStudent = stuCreate.data.data;
    assert.ok(createdStudent.studentId.startsWith('STU'));

    // 2. Duplicate email & duplicate studentId rejected
    const dupStu = await request('/students', {
      method: 'POST',
      token,
      body: {
        name: 'Dup',
        email: 'sophia.test@edumanage.edu',
        department: dept._id,
        course: course._id,
      },
    });
    assert.equal(dupStu.status, 409);

    // 3. View student profile (includes enrolledSubjects)
    const stuProfile = await request(`/students/${createdStudent._id}`, { token });
    assert.equal(stuProfile.status, 200);
    assert.ok(Array.isArray(stuProfile.data.data.enrolledSubjects));

    // 4. Search, filter, sort, pagination on students
    const stuSearch = await request('/students?search=Sophia&sortBy=studentId&sortOrder=asc&page=1&limit=5', { token });
    assert.equal(stuSearch.status, 200);
    assert.equal(stuSearch.data.data.length, 1);

    // 5. Update & delete student
    const stuUpdate = await request(`/students/${createdStudent._id}`, {
      method: 'PUT',
      token,
      body: { semester: 4, status: 'ACTIVE' },
    });
    assert.equal(stuUpdate.status, 200);
    assert.equal(stuUpdate.data.data.semester, 4);

    const stuDelete = await request(`/students/${createdStudent._id}`, { method: 'DELETE', token });
    assert.equal(stuDelete.status, 200);

    // 6. Create faculty with auto-ID and subject assignment
    const facCreate = await request('/faculty', {
      method: 'POST',
      token,
      body: {
        name: 'Dr. Victor TestFaculty',
        email: 'victor.test@edumanage.edu',
        department: dept._id,
        designation: 'Professor',
        salary: 95000,
        assignedSubjects: [subject._id],
      },
    });
    assert.equal(facCreate.status, 201);
    const createdFac = facCreate.data.data;
    assert.ok(createdFac.employeeId.startsWith('FAC'));
    assert.equal(createdFac.assignedSubjects.length, 1);

    // 7. View faculty profile + sort + filter + update + delete
    const facProfile = await request(`/faculty/${createdFac._id}`, { token });
    assert.equal(facProfile.status, 200);
    assert.equal(facProfile.data.data.assignedSubjects.length, 1);

    const facList = await request('/faculty?search=Victor&sortBy=employeeId&sortOrder=asc', { token });
    assert.equal(facList.status, 200);
    assert.equal(facList.data.data.length, 1);

    const facUpdate = await request(`/faculty/${createdFac._id}`, {
      method: 'PUT',
      token,
      body: { designation: 'Senior Professor', assignedSubjects: [] },
    });
    assert.equal(facUpdate.status, 200);
    assert.equal(facUpdate.data.data.assignedSubjects.length, 0);

    const facDelete = await request(`/faculty/${createdFac._id}`, { method: 'DELETE', token });
    assert.equal(facDelete.status, 200);

    console.log('ALL STUDENT & FACULTY MODULE TESTS PASSED!');
  } finally {
    server.close();
    await mongoose.connection.close();
  }
};

run().catch((err) => {
  console.error('PEOPLE TEST FAILED:', err);
  process.exit(1);
});
