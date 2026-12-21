import { z } from 'zod';

const optionalTrimmedString = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v === '' ? undefined : v));

export const createFacultySchema = z.object({
  name: z.string().trim().min(2, 'Faculty name is required').max(100),
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(6, 'Password must be at least 6 characters').optional(),
  phone: z.string().trim().optional().default(''),
  employeeId: optionalTrimmedString.refine(
    (v) => !v || v.length >= 3,
    'Employee ID must be at least 3 characters'
  ),
  department: z.string().min(1, 'Department is required'),
  designation: z.string().trim().min(2, 'Designation is required'),
  qualification: z.string().trim().optional().default(''),
  specialization: z.string().trim().optional().default(''),
  joiningDate: z.string().optional(),
  salary: z.coerce.number().min(0).optional().default(0),
  officeLocation: z.string().trim().optional().default(''),
  status: z.enum(['ACTIVE', 'ON_LEAVE', 'INACTIVE']).optional().default('ACTIVE'),
  assignedSubjects: z.array(z.string()).optional(),
});

export const updateFacultySchema = createFacultySchema.partial().omit({ password: true });
