import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  GraduationCap,
  Lock,
  Mail,
  ShieldCheck,
  BookOpen,
  Users,
  ArrowRight,
  Eye,
  EyeOff,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { getRoleHomePath } from '@/routes/ProtectedRoute';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const loginSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

const DEMO_ACCOUNTS = [
  { role: 'Admin', email: 'admin@edumanage.edu', password: 'Password@123', badge: 'Full ERP' },
  { role: 'Faculty', email: 'faculty@edumanage.edu', password: 'Password@123', badge: 'Grading' },
  { role: 'Student', email: 'student@edumanage.edu', password: 'Password@123', badge: 'Portal' },
];

export function LoginPage() {
  const { login } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (values) => {
    setServerError('');
    setSubmitting(true);
    try {
      const loggedUser = await login(values);
      toast.success(`Welcome back, ${loggedUser.name}`, `Signed in as ${loggedUser.role}`);
      navigate(getRoleHomePath(loggedUser.role), { replace: true });
    } catch (err) {
      setServerError(err.message || 'Invalid credentials');
      toast.error('Sign in failed', err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (acc) => {
    setValue('email', acc.email, { shouldValidate: true });
    setValue('password', acc.password, { shouldValidate: true });
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-slate-50">
      {/* Left Brand Panel */}
      <div className="hidden lg:flex flex-col justify-between bg-slate-900 p-12 text-white relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,_rgba(79,70,229,0.28),_transparent_55%)]" />
        <div className="relative z-10 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600 shadow-lg">
            <GraduationCap className="h-6 w-6 text-white" />
          </div>
          <div>
            <span className="text-xl font-bold tracking-tight">EduManage</span>
            <p className="text-xs text-indigo-300">Higher Education ERP Platform</p>
          </div>
        </div>

        <div className="relative z-10 space-y-8 max-w-lg">
          <h1 className="text-4xl font-bold leading-tight tracking-tight">
            Unified academic operations for modern institutions.
          </h1>
          <p className="text-slate-300 text-base leading-relaxed">
            Streamline student admissions, faculty workloads, attendance tracking, examinations,
            fee billing, and real-time institutional analytics from one secure workspace.
          </p>

          <div className="grid grid-cols-1 gap-4 pt-2">
            {[
              { icon: ShieldCheck, title: 'Role-Based Access Control', desc: 'Dedicated portals for Administrators, Faculty, and Students.' },
              { icon: BookOpen, title: 'Academic Lifecycle Management', desc: 'Departments, courses, subjects, attendance, and automated grading.' },
              { icon: Users, title: 'Real-Time Analytics & Billing', desc: 'Live enrollment metrics, attendance trends, and fee invoicing.' },
            ].map((feat) => {
              const Icon = feat.icon;
              return (
                <div key={feat.title} className="flex items-start gap-3.5 rounded-xl border border-slate-800 bg-slate-800/40 p-4">
                  <div className="rounded-lg bg-indigo-600/20 p-2 text-indigo-400">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-white">{feat.title}</h3>
                    <p className="text-xs text-slate-400 mt-0.5">{feat.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <p className="relative z-10 text-xs text-slate-500">
          © 2026 EduManage Academic Systems. Enterprise MERN Architecture.
        </p>
      </div>

      {/* Right Auth Form */}
      <div className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          <div className="flex items-center gap-2.5 lg:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-700 text-white">
              <GraduationCap className="h-5 w-5" />
            </div>
            <span className="text-xl font-bold text-slate-900">EduManage</span>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-card">
            <div className="mb-6">
              <h2 className="text-2xl font-bold text-slate-900">Sign in to EduManage</h2>
              <p className="mt-1 text-sm text-slate-500">
                Enter your institutional credentials to access your dashboard.
              </p>
            </div>

            {serverError && (
              <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                {serverError}
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="email">Email Address</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@edumanage.edu"
                    className="pl-9"
                    {...register('email')}
                  />
                </div>
                {errors.email && <p className="text-xs text-rose-600">{errors.email.message}</p>}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="••••••••"
                    className="pl-9 pr-10"
                    {...register('password')}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-2 rounded-md p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {errors.password && <p className="text-xs text-rose-600">{errors.password.message}</p>}
              </div>

              <Button type="submit" className="w-full h-10" disabled={submitting}>
                {submitting ? 'Signing in...' : 'Sign In'}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>

            {/* Seeded Demo Quick Fill */}
            <div className="mt-6 border-t border-slate-100 pt-5">
              <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Seeded Institutional Accounts (Quick Fill)
              </p>
              <div className="grid grid-cols-3 gap-2">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.role}
                    type="button"
                    onClick={() => fillDemo(acc)}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-2 text-left hover:border-indigo-300 hover:bg-indigo-50/50 transition-colors"
                  >
                    <span className="block text-xs font-semibold text-slate-800">{acc.role}</span>
                    <span className="block text-[10px] text-slate-500">{acc.badge}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <p className="text-center text-xs text-slate-500">
            Accounts are provisioned by your institution administrator. Contact IT Administration for onboarding.
          </p>
        </div>
      </div>
    </div>
  );
}
