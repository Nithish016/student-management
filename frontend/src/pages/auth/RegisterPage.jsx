import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { GraduationCap, ArrowLeft } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { authApi } from '@/services/edumanageApi';
import { getRoleHomePath } from '@/routes/ProtectedRoute';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const registerSchema = z.object({
  name: z.string().min(2, 'Full name is required'),
  email: z.string().email('Valid email address is required'),
  phone: z.string().optional(),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  department: z.string().min(1, 'Please select a department'),
  course: z.string().min(1, 'Please select a course'),
});

export function RegisterPage() {
  const { register: registerUser } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [options, setOptions] = useState({ departments: [], courses: [] });
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', phone: '', password: '', department: '', course: '' },
  });

  const selectedDept = watch('department');
  const filteredCourses = options.courses.filter((c) => c.department === selectedDept);

  useEffect(() => {
    authApi
      .getOptions()
      .then((res) => {
        const depts = res.data?.departments || [];
        const courses = res.data?.courses || [];
        setOptions({ departments: depts, courses });
        if (depts.length > 0) {
          setValue('department', depts[0]._id);
          const matching = courses.find((c) => c.department === depts[0]._id);
          if (matching) setValue('course', matching._id);
        }
      })
      .catch(() => {});
  }, [setValue]);

  const onSubmit = async (values) => {
    setSubmitting(true);
    try {
      const user = await registerUser(values);
      toast.success('Registration complete', 'Welcome to EduManage Student Portal');
      navigate(getRoleHomePath(user.role), { replace: true });
    } catch (err) {
      toast.error('Registration failed', err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 shadow-card">
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-700 text-white">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">Student Registration</h1>
              <p className="text-xs text-slate-500">Enroll in EduManage Student Portal</p>
            </div>
          </div>
          <Link to="/login" className="inline-flex items-center gap-1 text-xs font-medium text-indigo-700 hover:underline">
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Login
          </Link>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Full Name</Label>
              <Input placeholder="John Doe" {...register('name')} />
              {errors.name && <p className="text-xs text-rose-600">{errors.name.message}</p>}
            </div>
            <div className="space-y-1.5">
              <Label>Phone Number</Label>
              <Input placeholder="+1 555 010 2020" {...register('phone')} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Email Address</Label>
            <Input type="email" placeholder="student.name@edumanage.edu" {...register('email')} />
            {errors.email && <p className="text-xs text-rose-600">{errors.email.message}</p>}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Department</Label>
              <select
                className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                {...register('department', {
                  onChange: (e) => {
                    const firstCourse = options.courses.find((c) => c.department === e.target.value);
                    setValue('course', firstCourse?._id || '');
                  },
                })}
              >
                <option value="">Select department</option>
                {options.departments.map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.name} ({d.code})
                  </option>
                ))}
              </select>
              {errors.department && <p className="text-xs text-rose-600">{errors.department.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label>Course / Program</Label>
              <select
                className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                {...register('course')}
              >
                <option value="">Select course</option>
                {filteredCourses.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
              {errors.course && <p className="text-xs text-rose-600">{errors.course.message}</p>}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Password</Label>
            <Input type="password" placeholder="Minimum 6 characters" {...register('password')} />
            {errors.password && <p className="text-xs text-rose-600">{errors.password.message}</p>}
          </div>

          <Button type="submit" className="w-full h-10" disabled={submitting}>
            {submitting ? 'Creating Account...' : 'Create Student Account'}
          </Button>
        </form>
      </div>
    </div>
  );
}
