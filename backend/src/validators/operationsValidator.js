import { z } from 'zod';

export const bulkAttendanceSchema = z.object({
  subject: z.string().min(1, 'Subject is required'),
  course: z.string().min(1, 'Course is required'),
  department: z.string().optional(),
  semester: z.coerce.number().int().min(1).max(12).optional(),
  section: z.string().trim().toUpperCase().optional().default('A'),
  date: z.string().min(1, 'Date is required'),
  records: z
    .array(
      z.object({
        student: z.string().min(1),
        status: z.enum(['PRESENT', 'ABSENT', 'LATE', 'EXCUSED']),
        remarks: z.string().trim().optional().default(''),
      })
    )
    .min(1, 'At least one attendance record is required'),
});

export const updateAttendanceSchema = z.object({
  status: z.enum(['PRESENT', 'ABSENT', 'LATE', 'EXCUSED']),
  remarks: z.string().trim().optional().default(''),
  reason: z.string().trim().min(3, 'Correction reason is required for the audit log'),
});

export const examinationSchema = z.object({
  title: z.string().trim().min(2, 'Examination title is required'),
  examType: z.enum(['MIDTERM', 'FINAL', 'QUIZ', 'PRACTICAL', 'ASSIGNMENT']),
  department: z.string().min(1, 'Department is required'),
  course: z.string().min(1, 'Course is required'),
  subject: z.string().min(1, 'Subject is required'),
  semester: z.coerce.number().int().min(1).max(12),
  section: z.string().trim().toUpperCase().optional().default('A'),
  date: z.string().min(1, 'Date is required'),
  maxMarks: z.coerce.number().min(1).default(100),
  passingMarks: z.coerce.number().min(0).default(40),
  academicYear: z.string().trim().default('2026-2027'),
  status: z.enum(['SCHEDULED', 'ONGOING', 'COMPLETED', 'PUBLISHED']).optional().default('SCHEDULED'),
});

export const gradingRulesSchema = z.object({
  tiers: z
    .array(
      z.object({
        grade: z.string().trim().min(1).max(5),
        minPercentage: z.coerce.number().min(0).max(100),
        maxPercentage: z.coerce.number().min(0).max(100),
        gradePoint: z.coerce.number().min(0).max(10),
        remarks: z.string().trim().optional().default(''),
      })
    )
    .min(1, 'At least one grading tier is required'),
});

export const bulkMarksSchema = z.object({
  examination: z.string().min(1, 'Examination is required'),
  entries: z
    .array(
      z.object({
        student: z.string().min(1),
        marksObtained: z.coerce.number().min(0),
        status: z.enum(['PASS', 'FAIL', 'ABSENT']).optional(),
        remarks: z.string().trim().optional().default(''),
      })
    )
    .min(1, 'At least one marks entry is required'),
});

export const createFeeStructureSchema = z.object({
  title: z.string().trim().min(2, 'Title is required'),
  department: z.string().min(1, 'Department is required'),
  course: z.string().min(1, 'Course is required'),
  semester: z.coerce.number().int().min(1).max(12),
  academicYear: z.string().trim().default('2026-2027'),
  feeType: z.enum(['TUITION', 'HOSTEL', 'EXAM', 'LIBRARY', 'LAB', 'TRANSPORT', 'OTHER']).default('TUITION'),
  amount: z.coerce.number().positive('Amount must be greater than 0'),
  dueDate: z.string().min(1, 'Due date is required'),
  description: z.string().trim().optional().default(''),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional().default('ACTIVE'),
});

export const createFeeSchema = z.object({
  student: z.string().min(1, 'Student is required'),
  semester: z.coerce.number().int().min(1).max(12),
  academicYear: z.string().trim().default('2026-2027'),
  feeType: z.enum(['TUITION', 'HOSTEL', 'EXAM', 'LIBRARY', 'LAB', 'TRANSPORT', 'OTHER']).default('TUITION'),
  amount: z.coerce.number().positive('Fee amount must be greater than 0'),
  dueDate: z.string().min(1, 'Due date is required'),
  description: z.string().trim().optional().default(''),
});

export const recordPaymentSchema = z.object({
  amount: z.coerce.number().positive('Payment amount must be greater than 0'),
  method: z.enum(['CASH', 'CARD', 'BANK_TRANSFER', 'UPI', 'CHEQUE']).default('BANK_TRANSFER'),
  transactionId: z.string().trim().min(2, 'Reference or transaction ID is required'),
  remarks: z.string().trim().optional().default(''),
});

export const createNotificationSchema = z.object({
  title: z.string().trim().min(2, 'Title is required'),
  message: z.string().trim().min(2, 'Message is required'),
  category: z
    .enum(['ASSIGNMENT', 'TIMETABLE', 'ATTENDANCE', 'EXAMINATION', 'RESULT', 'FEE', 'GENERAL'])
    .optional()
    .default('GENERAL'),
  type: z.enum(['INFO', 'SUCCESS', 'WARNING', 'ALERT']).default('INFO'),
  targetRole: z
    .enum(['ALL', 'ADMIN', 'FACULTY', 'STUDENT', 'SPECIFIC', 'DEPARTMENT', 'CLASS'])
    .default('ALL'),
  targetDepartment: z.string().optional().nullable(),
  targetCourse: z.string().optional().nullable(),
  targetSemester: z.coerce.number().int().min(1).max(12).optional().nullable(),
  targetSection: z.string().trim().toUpperCase().optional().nullable(),
  recipients: z.array(z.string()).optional().default([]),
  link: z.string().trim().optional().default(''),
  sendEmail: z.boolean().optional().default(true),
});

const TIMETABLE_DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
const TIME_24H_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

const hhmmToMinutes = (val) => {
  const [h, m] = val.split(':').map(Number);
  return h * 60 + m;
};

export const timetableSchema = z
  .object({
    departmentId: z.string().min(1, 'Department is required'),
    courseId: z.string().min(1, 'Course is required'),
    semester: z.coerce.number().int().min(1).max(12),
    section: z.string().trim().toUpperCase().optional().default('A'),
    subjectId: z.string().min(1, 'Subject is required'),
    facultyId: z.string().min(1, 'Faculty is required'),
    dayOfWeek: z.enum(TIMETABLE_DAYS),
    startTime: z.string().regex(TIME_24H_REGEX, 'Start time must be in HH:mm format'),
    endTime: z.string().regex(TIME_24H_REGEX, 'End time must be in HH:mm format'),
    roomNumber: z.string().trim().toUpperCase().min(1, 'Classroom / room number is required'),
    academicYear: z.string().trim().optional().default('2026-2027'),
    status: z.enum(['ACTIVE', 'CANCELLED']).optional().default('ACTIVE'),
  })
  .refine((d) => hhmmToMinutes(d.startTime) < hhmmToMinutes(d.endTime), {
    message: 'End time must be later than start time',
    path: ['endTime'],
  });

export const updateTimetableSchema = z
  .object({
    departmentId: z.string().min(1).optional(),
    courseId: z.string().min(1).optional(),
    semester: z.coerce.number().int().min(1).max(12).optional(),
    section: z.string().trim().toUpperCase().optional(),
    subjectId: z.string().min(1).optional(),
    facultyId: z.string().min(1).optional(),
    dayOfWeek: z.enum(TIMETABLE_DAYS).optional(),
    startTime: z.string().regex(TIME_24H_REGEX, 'Start time must be in HH:mm format').optional(),
    endTime: z.string().regex(TIME_24H_REGEX, 'End time must be in HH:mm format').optional(),
    roomNumber: z.string().trim().toUpperCase().min(1).optional(),
    academicYear: z.string().trim().optional(),
    status: z.enum(['ACTIVE', 'CANCELLED']).optional(),
  })
  .refine(
    (d) => !d.startTime || !d.endTime || hhmmToMinutes(d.startTime) < hhmmToMinutes(d.endTime),
    {
      message: 'End time must be later than start time',
      path: ['endTime'],
    }
  );

const coerceBoolean = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
  .transform((v) => v === true || v === 'true' || v === '1');

export const createAssignmentSchema = z.object({
  title: z.string().trim().min(2, 'Assignment title is required').max(200),
  description: z.string().trim().min(3, 'Assignment description is required'),
  instructions: z.string().trim().optional().default(''),
  subjectId: z.string().min(1, 'Subject is required'),
  dueDate: z.string().min(1, 'Deadline date is required'),
  maxMarks: z.coerce.number().min(1, 'Max marks must be at least 1').max(1000).default(100),
  allowLateSubmission: coerceBoolean.optional().default(false),
  attachmentUrl: z.string().trim().optional().default(''),
  status: z.enum(['DRAFT', 'PUBLISHED', 'CLOSED']).optional().default('PUBLISHED'),
});

export const updateAssignmentSchema = z.object({
  title: z.string().trim().min(2).max(200).optional(),
  description: z.string().trim().min(3).optional(),
  instructions: z.string().trim().optional(),
  subjectId: z.string().min(1).optional(),
  dueDate: z.string().min(1).optional(),
  maxMarks: z.coerce.number().min(1).max(1000).optional(),
  allowLateSubmission: coerceBoolean.optional(),
  attachmentUrl: z.string().trim().optional(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'CLOSED']).optional(),
});

export const gradeSubmissionSchema = z.object({
  marks: z.coerce.number().min(0, 'Marks cannot be negative'),
  feedback: z.string().trim().optional().default(''),
});
