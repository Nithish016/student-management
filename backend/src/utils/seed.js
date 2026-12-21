import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { User } from '../models/User.js';
import { Department } from '../models/Department.js';
import { Course } from '../models/Course.js';
import { Subject } from '../models/Subject.js';
import { Faculty } from '../models/Faculty.js';
import { Student } from '../models/Student.js';
import { Attendance } from '../models/Attendance.js';
import { Examination } from '../models/Examination.js';
import { Marks } from '../models/Marks.js';
import { Fee } from '../models/Fee.js';
import { FeeStructure } from '../models/FeeStructure.js';
import { Timetable } from '../models/Timetable.js';
import { Assignment } from '../models/Assignment.js';
import { Submission } from '../models/Submission.js';
import { Notification } from '../models/Notification.js';
import { calculateGrade, normalizeUtcDate } from './academicHelpers.js';

export const seedDatabase = async () => {
  console.log('Clearing existing database records...');
  await Promise.all([
    User.deleteMany({}),
    Department.deleteMany({}),
    Course.deleteMany({}),
    Subject.deleteMany({}),
    Faculty.deleteMany({}),
    Student.deleteMany({}),
    Attendance.deleteMany({}),
    Examination.deleteMany({}),
    Marks.deleteMany({}),
    Fee.deleteMany({}),
    FeeStructure.deleteMany({}),
    Timetable.deleteMany({}),
    Assignment.deleteMany({}),
    Submission.deleteMany({}),
    Notification.deleteMany({}),
  ]);

  // 1. Admin User
  const adminUser = await User.create({
    name: 'Dr. Eleanor Vance',
    email: 'admin@edumanage.edu',
    password: 'Password@123',
    role: 'ADMIN',
    phone: '+1 (555) 100-0001',
  });

  // 2. Departments
  const [cseDept, eceDept, bbaDept, mechDept] = await Department.create([
    {
      name: 'Computer Science & Engineering',
      code: 'CSE',
      description: 'Focuses on algorithms, distributed systems, AI, and software architecture.',
      establishedYear: 2005,
    },
    {
      name: 'Electronics & Communication',
      code: 'ECE',
      description: 'VLSI design, embedded systems, signal processing, and IoT networks.',
      establishedYear: 2008,
    },
    {
      name: 'Business Administration',
      code: 'BBA',
      description: 'Finance, organizational strategy, analytics, and entrepreneurship.',
      establishedYear: 2012,
    },
    {
      name: 'Mechanical Engineering',
      code: 'MECH',
      description: 'Thermodynamics, robotics, manufacturing, and CAD/CAM systems.',
      establishedYear: 2006,
    },
  ]);

  // 3. Faculty Users & Profiles
  const facultyData = [
    {
      name: 'Prof. Marcus Sterling',
      email: 'faculty@edumanage.edu',
      phone: '+1 (555) 201-1001',
      employeeId: 'FAC20260001',
      department: cseDept._id,
      designation: 'Professor & HOD',
      qualification: 'Ph.D. in Distributed Systems',
      specialization: 'Cloud Architecture & Databases',
      salary: 98000,
      officeLocation: 'Block A - Room 302',
    },
    {
      name: 'Dr. Priya Nair',
      email: 'priya.nair@edumanage.edu',
      phone: '+1 (555) 201-1002',
      employeeId: 'FAC20260002',
      department: cseDept._id,
      designation: 'Associate Professor',
      qualification: 'Ph.D. in Machine Learning',
      specialization: 'Artificial Intelligence & Data Mining',
      salary: 86000,
      officeLocation: 'Block A - Room 308',
    },
    {
      name: 'Dr. Alan Mercer',
      email: 'alan.mercer@edumanage.edu',
      phone: '+1 (555) 201-1003',
      employeeId: 'FAC20260003',
      department: eceDept._id,
      designation: 'Professor',
      qualification: 'Ph.D. in Microelectronics',
      specialization: 'VLSI & Embedded Systems',
      salary: 92000,
      officeLocation: 'Block B - Room 204',
    },
    {
      name: 'Prof. Sophia Chen',
      email: 'sophia.chen@edumanage.edu',
      phone: '+1 (555) 201-1004',
      employeeId: 'FAC20260004',
      department: bbaDept._id,
      designation: 'Associate Professor',
      qualification: 'MBA, Ph.D. in Finance',
      specialization: 'Corporate Finance & Econometrics',
      salary: 84000,
      officeLocation: 'Block C - Room 105',
    },
  ];

  const facultyDocs = [];
  for (const f of facultyData) {
    const u = await User.create({
      name: f.name,
      email: f.email,
      password: 'Password@123',
      role: 'FACULTY',
      phone: f.phone,
    });
    const fac = await Faculty.create({
      user: u._id,
      employeeId: f.employeeId,
      department: f.department,
      designation: f.designation,
      qualification: f.qualification,
      specialization: f.specialization,
      salary: f.salary,
      officeLocation: f.officeLocation,
    });
    facultyDocs.push(fac);
  }

  // Assign HODs
  cseDept.hod = facultyDocs[0]._id;
  eceDept.hod = facultyDocs[2]._id;
  bbaDept.hod = facultyDocs[3]._id;
  await Promise.all([cseDept.save(), eceDept.save(), bbaDept.save()]);

  // 4. Courses
  const [btechCse, mtechAi, btechEce, bbaFin, btechMech] = await Course.create([
    {
      name: 'B.Tech Computer Science',
      code: 'BTCSE',
      department: cseDept._id,
      durationYears: 4,
      totalSemesters: 8,
      credits: 160,
      description: 'Undergraduate degree in computer science and software engineering.',
    },
    {
      name: 'M.Tech Artificial Intelligence',
      code: 'MTAI',
      department: cseDept._id,
      durationYears: 2,
      totalSemesters: 4,
      credits: 80,
      description: 'Postgraduate specialization in deep learning and intelligent systems.',
    },
    {
      name: 'B.Tech Electronics & Comm.',
      code: 'BTECE',
      department: eceDept._id,
      durationYears: 4,
      totalSemesters: 8,
      credits: 160,
      description: 'Undergraduate engineering in electronics and telecommunications.',
    },
    {
      name: 'BBA Financial Analytics',
      code: 'BBAFA',
      department: bbaDept._id,
      durationYears: 3,
      totalSemesters: 6,
      credits: 120,
      description: 'Undergraduate business management with quantitative finance.',
    },
    {
      name: 'B.Tech Mechanical Engineering',
      code: 'BTMECH',
      department: mechDept._id,
      durationYears: 4,
      totalSemesters: 8,
      credits: 160,
      description: 'Undergraduate program in mechanics, robotics, and thermal engineering.',
    },
  ]);

  // 5. Subjects
  const subjects = await Subject.create([
    {
      name: 'Data Structures & Algorithms',
      code: 'CS301',
      course: btechCse._id,
      department: cseDept._id,
      semester: 3,
      credits: 4,
      faculty: facultyDocs[0]._id,
    },
    {
      name: 'Database Management Systems',
      code: 'CS302',
      course: btechCse._id,
      department: cseDept._id,
      semester: 3,
      credits: 4,
      faculty: facultyDocs[0]._id,
    },
    {
      name: 'Machine Learning Foundations',
      code: 'CS303',
      course: btechCse._id,
      department: cseDept._id,
      semester: 3,
      credits: 4,
      faculty: facultyDocs[1]._id,
    },
    {
      name: 'Operating Systems',
      code: 'CS304',
      course: btechCse._id,
      department: cseDept._id,
      semester: 3,
      credits: 3,
      faculty: facultyDocs[1]._id,
    },
    {
      name: 'Digital Signal Processing',
      code: 'EC301',
      course: btechEce._id,
      department: eceDept._id,
      semester: 3,
      credits: 4,
      faculty: facultyDocs[2]._id,
    },
    {
      name: 'Corporate Finance',
      code: 'BA201',
      course: bbaFin._id,
      department: bbaDept._id,
      semester: 2,
      credits: 3,
      faculty: facultyDocs[3]._id,
    },
  ]);

  // Sync assignedSubjects on Faculty profiles
  await Promise.all([
    Faculty.findByIdAndUpdate(facultyDocs[0]._id, { assignedSubjects: [subjects[0]._id, subjects[1]._id] }),
    Faculty.findByIdAndUpdate(facultyDocs[1]._id, { assignedSubjects: [subjects[2]._id, subjects[3]._id] }),
    Faculty.findByIdAndUpdate(facultyDocs[2]._id, { assignedSubjects: [subjects[4]._id] }),
    Faculty.findByIdAndUpdate(facultyDocs[3]._id, { assignedSubjects: [subjects[5]._id] }),
  ]);

  // 6. Students
  const studentSeed = [
    {
      name: 'Aarav Sharma',
      email: 'student@edumanage.edu',
      studentId: 'STU20260001',
      department: cseDept._id,
      course: btechCse._id,
      semester: 3,
      batch: '2025-2029',
      gender: 'MALE',
      guardianName: 'Rajesh Sharma',
      guardianPhone: '+1 (555) 301-9001',
      address: '420 University Ave, Apt 4B',
    },
    {
      name: 'Maya Lin',
      email: 'maya.lin@edumanage.edu',
      studentId: 'STU20260002',
      department: cseDept._id,
      course: btechCse._id,
      semester: 3,
      batch: '2025-2029',
      gender: 'FEMALE',
      guardianName: 'Wei Lin',
      guardianPhone: '+1 (555) 301-9002',
    },
    {
      name: 'Liam OConnor',
      email: 'liam.oconnor@edumanage.edu',
      studentId: 'STU20260003',
      department: cseDept._id,
      course: btechCse._id,
      semester: 3,
      batch: '2025-2029',
      gender: 'MALE',
      guardianName: 'Patrick OConnor',
      guardianPhone: '+1 (555) 301-9003',
    },
    {
      name: 'Zara Patel',
      email: 'zara.patel@edumanage.edu',
      studentId: 'STU20260004',
      department: cseDept._id,
      course: btechCse._id,
      semester: 3,
      batch: '2025-2029',
      gender: 'FEMALE',
      guardianName: 'Meera Patel',
      guardianPhone: '+1 (555) 301-9004',
    },
    {
      name: 'Ethan Brooks',
      email: 'ethan.brooks@edumanage.edu',
      studentId: 'STU20260005',
      department: eceDept._id,
      course: btechEce._id,
      semester: 3,
      batch: '2025-2029',
      gender: 'MALE',
      guardianName: 'Sarah Brooks',
      guardianPhone: '+1 (555) 301-9005',
    },
    {
      name: 'Chloe Bennett',
      email: 'chloe.bennett@edumanage.edu',
      studentId: 'STU20260006',
      department: bbaDept._id,
      course: bbaFin._id,
      semester: 2,
      batch: '2025-2028',
      gender: 'FEMALE',
      guardianName: 'David Bennett',
      guardianPhone: '+1 (555) 301-9006',
    },
    {
      name: 'Noah Kim',
      email: 'noah.kim@edumanage.edu',
      studentId: 'STU20260007',
      department: cseDept._id,
      course: mtechAi._id,
      semester: 1,
      batch: '2026-2028',
      gender: 'MALE',
      guardianName: 'Jin Kim',
      guardianPhone: '+1 (555) 301-9007',
    },
    {
      name: 'Isabella Rossi',
      email: 'isabella.rossi@edumanage.edu',
      studentId: 'STU20260008',
      department: mechDept._id,
      course: btechMech._id,
      semester: 3,
      batch: '2025-2029',
      gender: 'FEMALE',
      guardianName: 'Marco Rossi',
      guardianPhone: '+1 (555) 301-9008',
    },
  ];

  const studentDocs = [];
  for (const s of studentSeed) {
    const u = await User.create({
      name: s.name,
      email: s.email,
      password: 'Password@123',
      role: 'STUDENT',
      phone: '+1 (555) 400-00' + s.studentId.slice(-2),
    });
    const stu = await Student.create({
      user: u._id,
      studentId: s.studentId,
      rollNumber: `ROLL-${s.studentId.slice(-4)}`,
      department: s.department,
      course: s.course,
      semester: s.semester,
      section: 'A',
      academicYear: '2026-2027',
      batch: s.batch,
      phone: '+1 (555) 400-00' + s.studentId.slice(-2),
      gender: s.gender,
      guardianName: s.guardianName,
      guardianPhone: s.guardianPhone,
      address: s.address || 'Campus Residence Hall',
    });
    studentDocs.push(stu);
  }

  // 7. Attendance records over last 6 days for CSE students
  const cseStudents = studentDocs.slice(0, 4);
  const cseSubjects = subjects.slice(0, 4);
  const attendanceRecords = [];
  for (let dayOffset = 6; dayOffset >= 1; dayOffset--) {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - dayOffset);
    const normDate = normalizeUtcDate(d);

    for (let sIdx = 0; sIdx < cseSubjects.length; sIdx++) {
      const sub = cseSubjects[sIdx];
      for (let stIdx = 0; stIdx < cseStudents.length; stIdx++) {
        const stu = cseStudents[stIdx];
        // Realistic distribution: STU0003 has lower attendance (~66%) for low attendance alert
        let status = 'PRESENT';
        if (stIdx === 2 && (dayOffset + sIdx) % 3 === 0) status = 'ABSENT';
        else if ((dayOffset + stIdx + sIdx) % 9 === 0) status = 'ABSENT';
        else if ((dayOffset + stIdx) % 7 === 0) status = 'LATE';

        attendanceRecords.push({
          student: stu._id,
          subject: sub._id,
          course: btechCse._id,
          faculty: sub.faculty,
          date: normDate,
          status,
          markedBy: adminUser._id,
        });
      }
    }
  }
  await Attendance.insertMany(attendanceRecords);

  // 8. Examinations & Marks
  const [exam1, exam2, exam3, exam4] = await Examination.create([
    {
      title: 'Midterm Assessment - DSA',
      examType: 'MIDTERM',
      department: cseDept._id,
      course: btechCse._id,
      subject: subjects[0]._id,
      semester: 3,
      date: new Date(Date.now() - 14 * 86400000),
      maxMarks: 100,
      passingMarks: 40,
      academicYear: '2026-2027',
      status: 'PUBLISHED',
      createdBy: adminUser._id,
    },
    {
      title: 'Midterm Assessment - DBMS',
      examType: 'MIDTERM',
      department: cseDept._id,
      course: btechCse._id,
      subject: subjects[1]._id,
      semester: 3,
      date: new Date(Date.now() - 10 * 86400000),
      maxMarks: 100,
      passingMarks: 40,
      academicYear: '2026-2027',
      status: 'PUBLISHED',
      createdBy: adminUser._id,
    },
    {
      title: 'Lab Practical - ML Foundations',
      examType: 'PRACTICAL',
      department: cseDept._id,
      course: btechCse._id,
      subject: subjects[2]._id,
      semester: 3,
      date: new Date(Date.now() - 5 * 86400000),
      maxMarks: 50,
      passingMarks: 20,
      academicYear: '2026-2027',
      status: 'PUBLISHED',
      createdBy: adminUser._id,
    },
    {
      title: 'Final Semester Examination - OS',
      examType: 'FINAL',
      department: cseDept._id,
      course: btechCse._id,
      subject: subjects[3]._id,
      semester: 3,
      date: new Date(Date.now() + 12 * 86400000),
      maxMarks: 100,
      passingMarks: 40,
      academicYear: '2026-2027',
      status: 'SCHEDULED',
      createdBy: adminUser._id,
    },
  ]);

  const marksSeed = [];
  const scoreMatrix = [
    [91, 86, 46], // Aarav
    [88, 92, 48], // Maya
    [54, 34, 28], // Liam
    [79, 81, 41], // Zara
  ];
  const publishedExams = [exam1, exam2, exam3];
  for (let stIdx = 0; stIdx < cseStudents.length; stIdx++) {
    for (let eIdx = 0; eIdx < publishedExams.length; eIdx++) {
      const ex = publishedExams[eIdx];
      const score = scoreMatrix[stIdx][eIdx];
      const computed = calculateGrade(score, ex.maxMarks, ex.passingMarks);
      marksSeed.push({
        examination: ex._id,
        student: cseStudents[stIdx]._id,
        subject: ex.subject,
        marksObtained: score,
        maxMarks: ex.maxMarks,
        percentage: computed.percentage,
        grade: computed.grade,
        status: computed.status,
        enteredBy: adminUser._id,
      });
    }
  }
  await Marks.insertMany(marksSeed);

  // 9. Fee Structures & Fee Invoices
  const [fsTuitionCse, fsLabCse, fsTuitionEce] = await FeeStructure.create([
    {
      title: 'B.Tech CSE — Semester 3 Tuition',
      department: cseDept._id,
      course: btechCse._id,
      semester: 3,
      academicYear: '2026-2027',
      feeType: 'TUITION',
      amount: 4500,
      dueDate: new Date(Date.now() + 20 * 86400000),
      description: 'Standard semester tuition fee for B.Tech Computer Science',
      createdBy: adminUser._id,
    },
    {
      title: 'B.Tech CSE — Cloud & Systems Lab Fee',
      department: cseDept._id,
      course: btechCse._id,
      semester: 3,
      academicYear: '2026-2027',
      feeType: 'LAB',
      amount: 600,
      dueDate: new Date(Date.now() + 15 * 86400000),
      description: 'Computer Science Lab & Cloud Access Fee',
      createdBy: adminUser._id,
    },
    {
      title: 'B.Tech ECE — Semester 3 Tuition',
      department: eceDept._id,
      course: btechEce._id,
      semester: 3,
      academicYear: '2026-2027',
      feeType: 'TUITION',
      amount: 4200,
      dueDate: new Date(Date.now() + 10 * 86400000),
      description: 'Standard semester tuition fee for B.Tech Electronics',
      createdBy: adminUser._id,
    },
  ]);

  await Fee.create([
    {
      invoiceNumber: 'INV-2026-1001',
      feeStructure: fsTuitionCse._id,
      student: studentDocs[0]._id,
      semester: 3,
      academicYear: '2026-2027',
      feeType: 'TUITION',
      amount: 4500,
      paidAmount: 4500,
      dueDate: new Date(Date.now() - 20 * 86400000),
      status: 'PAID',
      description: 'Semester 3 Tuition Fee - B.Tech CSE',
      payments: [
        {
          receiptNumber: 'RCPT-2026-100001',
          amount: 4500,
          paymentDate: new Date(Date.now() - 25 * 86400000),
          method: 'BANK_TRANSFER',
          transactionId: 'NEFT-98412001',
          verificationSource: 'MANUAL_ADMIN_ENTRY',
          remarks: 'Verified bank transfer at accounts office',
          recordedBy: adminUser._id,
        },
      ],
      createdBy: adminUser._id,
    },
    {
      invoiceNumber: 'INV-2026-1002',
      feeStructure: fsLabCse._id,
      student: studentDocs[0]._id,
      semester: 3,
      academicYear: '2026-2027',
      feeType: 'LAB',
      amount: 600,
      paidAmount: 250,
      dueDate: new Date(Date.now() + 15 * 86400000),
      status: 'PARTIAL',
      description: 'Computer Science Lab & Cloud Computing Access Fee',
      payments: [
        {
          receiptNumber: 'RCPT-2026-100002',
          amount: 250,
          paymentDate: new Date(Date.now() - 3 * 86400000),
          method: 'UPI',
          transactionId: 'UPI-98412054',
          verificationSource: 'MANUAL_ADMIN_ENTRY',
          remarks: 'Partial installment verified by accounts',
          recordedBy: adminUser._id,
        },
      ],
      createdBy: adminUser._id,
    },
    {
      invoiceNumber: 'INV-2026-1003',
      feeStructure: fsTuitionCse._id,
      student: studentDocs[1]._id,
      semester: 3,
      academicYear: '2026-2027',
      feeType: 'TUITION',
      amount: 4500,
      paidAmount: 4500,
      dueDate: new Date(Date.now() - 10 * 86400000),
      status: 'PAID',
      description: 'Semester 3 Tuition Fee',
      payments: [
        {
          receiptNumber: 'RCPT-2026-100003',
          amount: 4500,
          paymentDate: new Date(Date.now() - 12 * 86400000),
          method: 'CARD',
          transactionId: 'POS-98412088',
          verificationSource: 'MANUAL_ADMIN_ENTRY',
          remarks: 'POS terminal receipt verified',
          recordedBy: adminUser._id,
        },
      ],
      createdBy: adminUser._id,
    },
    {
      invoiceNumber: 'INV-2026-1004',
      feeStructure: fsTuitionCse._id,
      student: studentDocs[2]._id,
      semester: 3,
      academicYear: '2026-2027',
      feeType: 'TUITION',
      amount: 4500,
      paidAmount: 0,
      dueDate: new Date(Date.now() - 5 * 86400000),
      status: 'OVERDUE',
      description: 'Semester 3 Tuition Fee',
      createdBy: adminUser._id,
    },
    {
      invoiceNumber: 'INV-2026-1005',
      student: studentDocs[3]._id,
      semester: 3,
      academicYear: '2026-2027',
      feeType: 'HOSTEL',
      amount: 1800,
      paidAmount: 900,
      dueDate: new Date(Date.now() + 20 * 86400000),
      status: 'PARTIAL',
      description: 'Semester 3 Campus Hostel Accommodation',
      payments: [
        {
          receiptNumber: 'RCPT-2026-100004',
          amount: 900,
          paymentDate: new Date(Date.now() - 7 * 86400000),
          method: 'BANK_TRANSFER',
          transactionId: 'WIRE-98412109',
          verificationSource: 'MANUAL_ADMIN_ENTRY',
          recordedBy: adminUser._id,
        },
      ],
      createdBy: adminUser._id,
    },
    {
      invoiceNumber: 'INV-2026-1006',
      feeStructure: fsTuitionEce._id,
      student: studentDocs[4]._id,
      semester: 3,
      academicYear: '2026-2027',
      feeType: 'TUITION',
      amount: 4200,
      paidAmount: 0,
      dueDate: new Date(Date.now() + 10 * 86400000),
      status: 'PENDING',
      description: 'Semester 3 Tuition Fee - B.Tech ECE',
      createdBy: adminUser._id,
    },
  ]);

  // 10. Timetable Slots (No conflicts)
  await Timetable.create([
    {
      departmentId: cseDept._id,
      courseId: btechCse._id,
      semester: 3,
      section: 'A',
      subjectId: subjects[0]._id,
      facultyId: facultyDocs[0]._id,
      dayOfWeek: 'MONDAY',
      startTime: '09:00',
      endTime: '10:00',
      roomNumber: 'CS-101',
    },
    {
      departmentId: cseDept._id,
      courseId: btechCse._id,
      semester: 3,
      section: 'A',
      subjectId: subjects[1]._id,
      facultyId: facultyDocs[0]._id,
      dayOfWeek: 'TUESDAY',
      startTime: '10:30',
      endTime: '11:30',
      roomNumber: 'CS-102',
    },
    {
      departmentId: cseDept._id,
      courseId: btechCse._id,
      semester: 3,
      section: 'A',
      subjectId: subjects[2]._id,
      facultyId: facultyDocs[1]._id,
      dayOfWeek: 'WEDNESDAY',
      startTime: '09:00',
      endTime: '10:30',
      roomNumber: 'LAB-201',
    },
  ]);

  // 11. Assignments & Submissions
  const assignment1 = await Assignment.create({
    title: 'Balanced Binary Trees & AVL Rotations',
    description: 'Implement AVL insertion, deletion, and height balancing in C++ or Java.',
    departmentId: cseDept._id,
    courseId: btechCse._id,
    semester: 3,
    subjectId: subjects[0]._id,
    facultyId: facultyDocs[0]._id,
    dueDate: new Date(Date.now() + 7 * 86400000),
    maxMarks: 100,
    status: 'PUBLISHED',
  });

  await Submission.create({
    assignmentId: assignment1._id,
    studentId: studentDocs[0]._id,
    content: 'Implemented AVL tree with LL, RR, LR, RL rotations and unit tests.',
    submissionUrl: 'https://github.com/example/avl-submission',
    status: 'GRADED',
    marks: 94,
    feedback: 'Clean implementation and thorough edge-case coverage.',
    gradedBy: adminUser._id,
    gradedAt: new Date(),
  });

  // 12. Notifications
  await Notification.create([
    {
      title: 'Fall Semester Final Exam Schedule Released',
      message: 'Final examination dates for Semester 3 courses have been published. Please check your Examinations portal.',
      type: 'INFO',
      targetRole: 'ALL',
      createdBy: adminUser._id,
      link: '/examinations',
    },
    {
      title: 'Midterm Results Published',
      message: 'Midterm marks for Data Structures & Algorithms and DBMS are now live for review.',
      type: 'SUCCESS',
      targetRole: 'STUDENT',
      createdBy: adminUser._id,
      link: '/student/marks',
    },
    {
      title: 'Faculty Grade Submission Reminder',
      message: 'Please finalize any pending practical evaluations before the end of this week.',
      type: 'WARNING',
      targetRole: 'FACULTY',
      createdBy: adminUser._id,
      link: '/faculty/marks',
    },
    {
      title: 'Fee Payment Deadline Approaching',
      message: 'Students with pending or partial lab/tuition invoices are requested to clear dues before the due date.',
      type: 'ALERT',
      targetRole: 'STUDENT',
      createdBy: adminUser._id,
      link: '/student/fees',
    },
  ]);

  console.log('EduManage database seeded successfully!');
  console.log('Demo Accounts:');
  console.log('  ADMIN   -> admin@edumanage.edu / Password@123');
  console.log('  FACULTY -> faculty@edumanage.edu / Password@123');
  console.log('  STUDENT -> student@edumanage.edu / Password@123');
};

export const ensureDatabaseSeeded = async () => {
  const existingUsers = await User.countDocuments();
  if (existingUsers > 0) {
    return false;
  }
  console.log('Empty EduManage database detected — initializing collections and seed data...');
  await seedDatabase();
  return true;
};

const isDirectRun = process.argv[1] && process.argv[1].endsWith('seed.js');
if (isDirectRun) {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_SEED !== 'true') {
    console.error('Refusing to run destructive seed in production without ALLOW_SEED=true.');
    process.exit(1);
  }
  connectDB()
    .then(() => seedDatabase())
    .then(() => mongoose.connection.close())
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
