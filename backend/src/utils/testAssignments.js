import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import app from '../app.js';
import { seedDatabase } from './seed.js';

const PORT = 5063;
const BASE = `http://127.0.0.1:${PORT}/api`;

const request = async (path, { method = 'GET', token = null, body = null, isForm = false } = {}) => {
  const headers = {};
  if (!isForm) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
  });
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return { status: res.status, data: await res.json() };
  }
  return { status: res.status, data: Buffer.from(await res.arrayBuffer()) };
};

const run = async () => {
  await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/edumanage_assignments_test');
  await seedDatabase();
  const server = app.listen(PORT);

  try {
    const [facLogin, stuLogin] = await Promise.all([
      request('/auth/login', {
        method: 'POST',
        body: { email: 'faculty@edumanage.edu', password: 'Password@123' },
      }),
      request('/auth/login', {
        method: 'POST',
        body: { email: 'student@edumanage.edu', password: 'Password@123' },
      }),
    ]);

    const facToken = facLogin.data.data.token;
    const stuToken = stuLogin.data.data.token;

    // 1. Faculty gets assigned subject
    const subRes = await request('/subjects?mine=true', { token: facToken });
    const assignedSub = subRes.data.data[0];
    assert.ok(assignedSub);

    // 2. Student cannot create assignment (403)
    const stuCreate = await request('/assignments', {
      method: 'POST',
      token: stuToken,
      body: {
        title: 'Unauthorized',
        description: 'Should fail',
        subjectId: assignedSub._id,
        dueDate: new Date(Date.now() + 86400000).toISOString(),
      },
    });
    assert.equal(stuCreate.status, 403);

    // 3. Faculty creates assignment with attachment file (PDF)
    const createForm = new FormData();
    createForm.append('title', 'Graph Algorithms Assignment');
    createForm.append('description', 'Implement Dijkstra and BFS shortest paths.');
    createForm.append('instructions', 'Submit clean source code + complexity report PDF.');
    createForm.append('subjectId', assignedSub._id);
    createForm.append('dueDate', new Date(Date.now() + 3 * 86400000).toISOString());
    createForm.append('maxMarks', '50');
    createForm.append('allowLateSubmission', 'false');
    createForm.append('status', 'PUBLISHED');
    createForm.append('attachment', new Blob(['%PDF-1.4\nAssignment prompt'], { type: 'application/pdf' }), 'prompt.pdf');

    const createdRes = await request('/assignments', {
      method: 'POST',
      token: facToken,
      body: createForm,
      isForm: true,
    });
    assert.equal(createdRes.status, 201);
    const assignmentId = createdRes.data.data._id;
    assert.equal(createdRes.data.data.attachmentMetadata.fileName, 'prompt.pdf');

    // 4. Student downloads attachment & rejects invalid file extension
    const attDownload = await request(`/assignments/${assignmentId}/attachment`, { token: stuToken });
    assert.equal(attDownload.status, 200);

    const badSubForm = new FormData();
    badSubForm.append('file', new Blob(['#!/bin/sh'], { type: 'application/x-sh' }), 'script.sh');
    const badSub = await request(`/assignments/${assignmentId}/submit`, {
      method: 'POST',
      token: stuToken,
      body: badSubForm,
      isForm: true,
    });
    assert.equal(badSub.status, 400);

    // 5. Student uploads valid submission v1, then resubmits v2 -> tracks history
    const subV1 = new FormData();
    subV1.append('content', 'Initial draft submission');
    subV1.append('file', new Blob(['%PDF-1.4\nSolution v1'], { type: 'application/pdf' }), 'solution-v1.pdf');
    const submit1Res = await request(`/assignments/${assignmentId}/submit`, {
      method: 'POST',
      token: stuToken,
      body: subV1,
      isForm: true,
    });
    assert.equal(submit1Res.status, 201);
    assert.equal(submit1Res.data.data.history.length, 1);

    const subV2 = new FormData();
    subV2.append('content', 'Final revised submission');
    subV2.append('file', new Blob(['%PDF-1.4\nSolution v2'], { type: 'application/pdf' }), 'solution-v2.pdf');
    const submit2Res = await request(`/assignments/${assignmentId}/submit`, {
      method: 'POST',
      token: stuToken,
      body: subV2,
      isForm: true,
    });
    assert.equal(submit2Res.status, 200);
    assert.equal(submit2Res.data.data.history.length, 2);

    // 6. Faculty views & downloads submission, checks maxMarks guard, and grades submission
    const listSubs = await request(`/assignments/${assignmentId}/submissions`, { token: facToken });
    assert.equal(listSubs.status, 200);
    assert.equal(listSubs.data.data.length, 1);
    const submissionId = listSubs.data.data[0]._id;

    const dlSub = await request(`/assignments/submissions/${submissionId}/download`, { token: facToken });
    assert.equal(dlSub.status, 200);

    const overMarks = await request(`/assignments/submissions/${submissionId}/grade`, {
      method: 'PUT',
      token: facToken,
      body: { marks: 75, feedback: 'Too high' },
    });
    assert.equal(overMarks.status, 400);

    const gradeRes = await request(`/assignments/submissions/${submissionId}/grade`, {
      method: 'PUT',
      token: facToken,
      body: { marks: 46, feedback: 'Clean complexity analysis and tests.' },
    });
    assert.equal(gradeRes.status, 200);
    assert.equal(gradeRes.data.data.status, 'GRADED');
    assert.equal(gradeRes.data.data.marks, 46);

    // 7. Past-deadline enforcement unless allowLateSubmission=true
    const closedForm = new FormData();
    closedForm.append('title', 'Expired Homework');
    closedForm.append('description', 'Already past due');
    closedForm.append('subjectId', assignedSub._id);
    closedForm.append('dueDate', new Date(Date.now() - 86400000).toISOString());
    closedForm.append('allowLateSubmission', 'false');
    const expiredRes = await request('/assignments', {
      method: 'POST',
      token: facToken,
      body: closedForm,
      isForm: true,
    });
    assert.equal(expiredRes.status, 201);

    const lateBlockedForm = new FormData();
    lateBlockedForm.append('content', 'Too late attempt');
    const blockedRes = await request(`/assignments/${expiredRes.data.data._id}/submit`, {
      method: 'POST',
      token: stuToken,
      body: lateBlockedForm,
      isForm: true,
    });
    assert.equal(blockedRes.status, 400);

    console.log('ALL ASSIGNMENT MANAGEMENT WORKFLOW TESTS PASSED!');
  } finally {
    server.close();
    await mongoose.connection.close();
  }
};

run().catch((err) => {
  console.error('ASSIGNMENTS TEST FAILED:', err);
  process.exit(1);
});
