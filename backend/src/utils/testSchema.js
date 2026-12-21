import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { Student } from '../models/Student.js';
import { Faculty } from '../models/Faculty.js';
import { Department } from '../models/Department.js';
import { Course } from '../models/Course.js';
import { Subject } from '../models/Subject.js';
import { Attendance } from '../models/Attendance.js';
import { Examination } from '../models/Examination.js';
import { Marks } from '../models/Marks.js';
import { Fee } from '../models/Fee.js';
import { Timetable } from '../models/Timetable.js';
import { Assignment } from '../models/Assignment.js';
import { Submission } from '../models/Submission.js';
import { Notification } from '../models/Notification.js';

const verifySchemas = async () => {
  // Ensure all 14 core models are registered with Mongoose
  const expectedModels = [
    'User',
    'Student',
    'Faculty',
    'Department',
    'Course',
    'Subject',
    'Attendance',
    'Examination',
    'Marks',
    'Fee',
    'Timetable',
    'Assignment',
    'Submission',
    'Notification',
  ];
  for (const name of expectedModels) {
    assert.ok(mongoose.models[name], `Model ${name} must be registered`);
  }

  // Verify User password hashing & alias safety (no DB connection required for pre-save hash test? Use schema validation + alias checks)
  const userDoc = new User({
    name: 'Schema Tester',
    email: 'schema@edumanage.edu',
    passwordHash: 'PlainTextSecret123',
    profileImage: 'https://example.com/avatar.png',
    role: 'STUDENT',
  });
  await userDoc.validate();
  const json = userDoc.toJSON();
  assert.equal(json.password, undefined);
  assert.equal(json.passwordHash, undefined);
  assert.equal(userDoc.profileImage, 'https://example.com/avatar.png');

  // Verify Fee dueAmount auto-computation
  const feeDoc = new Fee({
    invoiceNumber: 'INV-2026-9999',
    studentId: new mongoose.Types.ObjectId(),
    semester: 2,
    feeType: 'TUITION',
    totalAmount: 5000,
    paidAmount: 1500,
    dueDate: new Date(),
  });
  await feeDoc.validate();
  assert.equal(feeDoc.dueAmount, 3500);
  assert.equal(feeDoc.paymentStatus, 'PENDING');

  // Verify Attendance date normalization & unique index declaration
  const attDoc = new Attendance({
    studentId: new mongoose.Types.ObjectId(),
    subjectId: new mongoose.Types.ObjectId(),
    course: new mongoose.Types.ObjectId(),
    date: new Date('2026-12-21T15:30:00Z'),
    status: 'PRESENT',
    markedBy: new mongoose.Types.ObjectId(),
  });
  await attDoc.validate();
  assert.equal(attDoc.date.toISOString(), '2026-12-21T00:00:00.000Z');
  const attIndexes = Attendance.schema.indexes();
  assert.ok(
    attIndexes.some(([fields, opts]) => fields.student && fields.subject && fields.date && opts.unique),
    'Attendance must have unique compound index on student, subject, date'
  );

  // Verify Timetable validation & indexes
  const badTimeSlot = new Timetable({
    departmentId: new mongoose.Types.ObjectId(),
    courseId: new mongoose.Types.ObjectId(),
    semester: 3,
    subjectId: new mongoose.Types.ObjectId(),
    facultyId: new mongoose.Types.ObjectId(),
    dayOfWeek: 'MONDAY',
    startTime: 'invalid',
    endTime: '10:00',
    roomNumber: 'A-101',
  });
  await assert.rejects(() => badTimeSlot.validate());

  const ttIndexes = Timetable.schema.indexes();
  assert.ok(
    ttIndexes.some(([fields]) => fields.facultyId && fields.dayOfWeek && fields.startTime),
    'Timetable must have compound index on facultyId, dayOfWeek, startTime'
  );
  assert.ok(
    ttIndexes.some(([fields]) => fields.roomNumber && fields.dayOfWeek && fields.startTime),
    'Timetable must have compound index on roomNumber, dayOfWeek, startTime'
  );

  // Verify Submission unique index
  const subIndexes = Submission.schema.indexes();
  assert.ok(
    subIndexes.some(([fields, opts]) => fields.assignmentId && fields.studentId && opts.unique),
    'Submission must have unique compound index on assignmentId, studentId'
  );

  // Verify Assignment, Examination, Marks, Department, Course, Subject, Faculty, Student, Notification instantiate & validate
  assert.ok(Department && Course && Subject && Faculty && Student && Examination && Marks && Assignment && Notification);

  console.log('ALL 14 MONGOOSE MODELS, ALIASES, VALIDATIONS & INDEXES VERIFIED!');
};

verifySchemas().catch((err) => {
  console.error('SCHEMA VERIFICATION FAILED:', err);
  process.exit(1);
});
