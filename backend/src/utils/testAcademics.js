import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import app from '../app.js';
import { seedDatabase } from './seed.js';

const PORT = 5058;
const BASE = `http://127.0.0.1:${PORT}/api`;

const request = async (path, { method = 'GET', token = null, body = null, binary = false } = {}) => {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (binary) {
    const buf = Buffer.from(await res.arrayBuffer());
    return { status: res.status, data: buf };
  }
  const data = await res.json();
  return { status: res.status, data };
};

const run = async () => {
  await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/edumanage_academics_test');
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

    // 1. Faculty gets assigned subjects & students
    const [subRes, stuRes] = await Promise.all([
      request('/subjects?mine=true', { token: facToken }),
      request('/students?all=true', { token: facToken }),
    ]);
    const assignedSub = subRes.data.data[0];
    const targetStudent = stuRes.data.data.find((s) => s.studentId === 'STU20260001');
    assert.ok(assignedSub);
    assert.ok(targetStudent);

    // 2. Faculty marks bulk daily attendance (returns 201)
    const today = new Date().toISOString().split('T')[0];
    const bulkAtt = await request('/attendance/bulk', {
      method: 'POST',
      token: facToken,
      body: {
        subject: assignedSub._id,
        course: assignedSub.course._id,
        department: assignedSub.department?._id || assignedSub.department,
        semester: assignedSub.semester,
        section: 'A',
        date: today,
        records: [{ student: targetStudent._id, status: 'ABSENT', remarks: 'Sick leave' }],
      },
    });
    assert.equal(bulkAtt.status, 201);
    const savedRec = bulkAtt.data.data.find((r) => String(r.student._id) === String(targetStudent._id));
    assert.equal(savedRec.status, 'ABSENT');

    // 2b. Duplicate daily attendance submission must be blocked with 409
    const dupAtt = await request('/attendance/bulk', {
      method: 'POST',
      token: facToken,
      body: {
        subject: assignedSub._id,
        course: assignedSub.course._id,
        section: 'A',
        date: today,
        records: [{ student: targetStudent._id, status: 'PRESENT', remarks: 'Duplicate' }],
      },
    });
    assert.equal(dupAtt.status, 409);

    // 3. Faculty corrects attendance record with required audit reason
    const updAtt = await request(`/attendance/${savedRec._id}`, {
      method: 'PUT',
      token: facToken,
      body: {
        status: 'EXCUSED',
        remarks: 'Medical certificate submitted',
        reason: 'Verified medical documentation',
      },
    });
    assert.equal(updAtt.status, 200);
    assert.equal(updAtt.data.data.status, 'EXCUSED');
    assert.ok(Array.isArray(updAtt.data.data.auditLogs) && updAtt.data.data.auditLogs.length >= 1);
    assert.equal(updAtt.data.data.auditLogs[0].previousStatus, 'ABSENT');
    assert.equal(updAtt.data.data.auditLogs[0].newStatus, 'EXCUSED');

    // 4. Faculty views daily/monthly/semester class attendance reports + PDF
    const [dailyReport, monthlyReport, pdfReport] = await Promise.all([
      request(`/attendance/report?period=daily&date=${today}&subject=${assignedSub._id}`, { token: facToken }),
      request(`/attendance/report?period=monthly&month=${today.slice(0, 7)}&subject=${assignedSub._id}`, { token: facToken }),
      request(`/attendance/report/pdf?period=semester&subject=${assignedSub._id}`, { token: facToken, binary: true }),
    ]);
    assert.equal(dailyReport.status, 200);
    assert.ok(dailyReport.data.data.length > 0);
    assert.equal(monthlyReport.status, 200);
    assert.equal(pdfReport.status, 200);
    assert.equal(pdfReport.data.subarray(0, 5).toString(), '%PDF-');

    // 5. Student views attendance percentage summary
    const stuSummary = await request('/attendance/summary', { token: stuToken });
    assert.equal(stuSummary.status, 200);
    assert.ok(typeof stuSummary.data.data.overall.overallPercentage === 'number');
    assert.ok(stuSummary.data.data.bySubject.length > 0);

    // 6. Only Admin schedules examinations (Faculty must get 403)
    const examPayload = {
      title: 'Quiz 2 - Indexing & B+ Trees',
      examType: 'QUIZ',
      department: assignedSub.department._id || assignedSub.department,
      course: assignedSub.course._id,
      subject: assignedSub._id,
      semester: assignedSub.semester,
      section: 'A',
      date: today,
      maxMarks: 50,
      passingMarks: 20,
      academicYear: '2026-2027',
      status: 'SCHEDULED',
    };
    const facExamAttempt = await request('/examinations', {
      method: 'POST',
      token: facToken,
      body: examPayload,
    });
    assert.equal(facExamAttempt.status, 403);

    const examCreate = await request('/examinations', {
      method: 'POST',
      token: adminToken,
      body: examPayload,
    });
    assert.equal(examCreate.status, 201);
    const newExam = examCreate.data.data;

    // 6b. Configurable Grading Rules endpoint
    const rulesRes = await request('/examinations/grading-rules', { token: adminToken });
    assert.equal(rulesRes.status, 200);
    assert.ok(Array.isArray(rulesRes.data.data.tiers) && rulesRes.data.data.tiers.length > 0);

    // 7. Faculty validates marks > maxMarks fails (400) and valid marks calculate grade
    const invalidMarks = await request('/marks/bulk', {
      method: 'POST',
      token: facToken,
      body: {
        examination: newExam._id,
        entries: [{ student: targetStudent._id, marksObtained: 55 }],
      },
    });
    assert.equal(invalidMarks.status, 400);

    const enterMarks = await request('/marks/bulk', {
      method: 'POST',
      token: facToken,
      body: {
        examination: newExam._id,
        entries: [{ student: targetStudent._id, marksObtained: 46, remarks: 'Great work' }],
      },
    });
    assert.equal(enterMarks.status, 200);
    assert.equal(enterMarks.data.data[0].percentage, 92);
    assert.equal(enterMarks.data.data[0].grade, 'A+');
    assert.equal(enterMarks.data.data[0].status, 'PASS');

    // 8. Before publishing, student should NOT see unpublished marks
    const stuMarksBefore = await request(`/marks?examination=${newExam._id}`, { token: stuToken });
    assert.equal(stuMarksBefore.status, 200);
    assert.equal(stuMarksBefore.data.data.length, 0);

    // 9. Publish exam results -> student sees marks + individual PDF performance report
    const publishRes = await request(`/examinations/${newExam._id}`, {
      method: 'PUT',
      token: facToken,
      body: { status: 'PUBLISHED' },
    });
    assert.equal(publishRes.status, 200);
    assert.equal(publishRes.data.data.status, 'PUBLISHED');

    const [stuMarksAfter, stuReportJson, stuReportPdf] = await Promise.all([
      request(`/marks?examination=${newExam._id}`, { token: stuToken }),
      request('/marks/report/me', { token: stuToken }),
      request('/marks/report/me/pdf', { token: stuToken, binary: true }),
    ]);
    assert.equal(stuMarksAfter.status, 200);
    assert.equal(stuMarksAfter.data.data.length, 1);
    assert.equal(stuMarksAfter.data.data[0].grade, 'A+');
    assert.equal(stuReportJson.status, 200);
    assert.ok(stuReportJson.data.data.summary.gpa > 0);
    assert.equal(stuReportPdf.status, 200);
    assert.equal(stuReportPdf.data.subarray(0, 5).toString(), '%PDF-');

    console.log('ALL ATTENDANCE & EXAMINATION MODULE TESTS PASSED!');
  } finally {
    server.close();
    await mongoose.connection.close();
  }
};

run().catch((err) => {
  console.error('ACADEMICS TEST FAILED:', err);
  process.exit(1);
});
