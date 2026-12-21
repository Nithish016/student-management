import { z } from 'zod';

const optionalTrimmedString = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v === '' ? undefined : v));

export const createStudentSchema = z.object({
  name: z.string().trim().min(2, 'Student name is required').max(100),
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(6, 'Password must be at least 6 characters').optional(),
  phone: z.string().trim().optional().default(''),
  studentId: optionalTrimmedString.refine(
    (v) => !v || v.length >= 3,
    'Student ID must be at least 3 characters'
  ),
  department: z.string().min(1, 'Department is required'),
  course: z.string().min(1, 'Course is required'),
  semester: z.coerce.number().int().min(1).max(12).default(1),
  batch: z.string().trim().min(2, 'Batch is required').default('2026-2030'),
  enrollmentDate: z.string().optional(),
  dateOfBirth: z.string().nullable().optional(),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER']).optional().default('OTHER'),
  address: z.string().trim().optional().default(''),
  guardianName: z.string().trim().optional().default(''),
  guardianPhone: z.string().trim().optional().default(''),
  status: z.enum(['ACTIVE', 'INACTIVE', 'GRADUATED', 'SUSPENDED']).optional().default('ACTIVE'),
});

export const updateStudentSchema = createStudentSchema.partial().omit({ password: true });
