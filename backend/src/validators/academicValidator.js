import { z } from 'zod';

export const departmentSchema = z.object({
  name: z.string().trim().min(2, 'Department name is required'),
  code: z.string().trim().min(2, 'Department code is required').max(15),
  description: z.string().trim().optional().default(''),
  hod: z.string().nullable().optional(),
  establishedYear: z.coerce.number().int().min(1900).max(2100).optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional().default('ACTIVE'),
});

export const courseSchema = z.object({
  name: z.string().trim().min(2, 'Course name is required'),
  code: z.string().trim().min(2, 'Course code is required').max(20),
  department: z.string().min(1, 'Department is required'),
  durationYears: z.coerce.number().int().min(1).max(6).default(4),
  totalSemesters: z.coerce.number().int().min(1).max(12).default(8),
  credits: z.coerce.number().int().min(1).default(160),
  description: z.string().trim().optional().default(''),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional().default('ACTIVE'),
});

export const subjectSchema = z.object({
  name: z.string().trim().min(2, 'Subject name is required'),
  code: z.string().trim().min(2, 'Subject code is required').max(20),
  course: z.string().min(1, 'Course is required'),
  department: z.string().min(1, 'Department is required'),
  semester: z.coerce.number().int().min(1).max(12),
  credits: z.coerce.number().int().min(1).max(10).default(4),
  faculty: z.string().nullable().optional(),
  description: z.string().trim().optional().default(''),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional().default('ACTIVE'),
});
