import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  UserCheck,
  Building2,
  BookOpen,
  CalendarCheck,
  DollarSign,
  ArrowUpRight,
  Clock,
  RefreshCw,
  UserPlus,
  ClipboardCheck,
  FilePlus2,
  Megaphone,
  GraduationCap,
  CreditCard,
  Bell,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  AreaChart,
  Area,
  Legend,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { analyticsApi } from '@/services/edumanageApi';
import { useToast } from '@/context/ToastContext';
import { PageHeader } from '@/components/common/PageHeader';
import { StatCard } from '@/components/common/StatCard';
import { DashboardSkeleton } from '@/components/common/SkeletonLoader';
import { ErrorState } from '@/components/common/ErrorState';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatCurrency, formatDate } from '@/utils/formatters';

const ATTENDANCE_COLORS = {
  PRESENT: '#10b981',
  LATE: '#f59e0b',
  ABSENT: '#ef4444',
  EXCUSED: '#0ea5e9',
};

const QUICK_ACTIONS = [
  {
    label: 'Enroll Student',
    sub: 'Add admission',
    to: '/admin/students',
    icon: UserPlus,
    cls: 'bg-indigo-50 text-indigo-700',
  },
  {
    label: 'Add Faculty',
    sub: 'Staff directory',
    to: '/admin/faculty',
    icon: GraduationCap,
    cls: 'bg-slate-100 text-slate-800',
  },
  {
    label: 'Mark Attendance',
    sub: 'Daily sessions',
    to: '/admin/attendance',
    icon: ClipboardCheck,
    cls: 'bg-emerald-50 text-emerald-700',
  },
  {
    label: 'Schedule Exam',
    sub: 'Exams & marks',
    to: '/admin/examinations',
    icon: FilePlus2,
    cls: 'bg-sky-50 text-sky-700',
  },
  {
    label: 'Issue Fee Invoice',
    sub: 'Billing & dues',
    to: '/admin/fees',
    icon: CreditCard,
    cls: 'bg-amber-50 text-amber-700',
  },
  {
    label: 'Send Notice',
    sub: 'Broadcast alert',
    to: '/admin/notifications',
    icon: Megaphone,
    cls: 'bg-rose-50 text-rose-700',
  },
];

const ACTIVITY_META = {
  ENROLLMENT: { icon: UserPlus, cls: 'bg-indigo-50 text-indigo-700' },
  PAYMENT: { icon: DollarSign, cls: 'bg-emerald-50 text-emerald-700' },
  ANNOUNCEMENT: { icon: Bell, cls: 'bg-amber-50 text-amber-700' },
};

export function AdminDashboard() {
  const { toast } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const loadDashboard = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError('');
      try {
        const res = await analyticsApi.adminDashboard();
        setData(res.data);
      } catch (err) {
        setError(err.message || 'Could not load dashboard metrics.');
        toast.error('Failed to load dashboard', err.message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (loading) return <DashboardSkeleton cards={6} />;
  if (error || !data) {
    return (
      <ErrorState
        title="Dashboard failed to load"
        message={error}
        onRetry={() => loadDashboard()}
      />
    );
  }

  const { kpis, charts, recentStudents, upcomingExams, recentActivities = [] } = data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Admin Executive Dashboard"
        description="Live institutional overview across student enrollment, faculty capacity, attendance, and fee collection."
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => loadDashboard(true)}
              disabled={refreshing}
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            <Link to="/admin/reports">
              <Button size="sm">
                Full Analytics
                <ArrowUpRight className="h-4 w-4" />
              </Button>
            </Link>
          </>
        }
      />

      {/* Quick Actions Strip */}
      <Card>
        <CardContent className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Quick Actions
            </p>
            <span className="text-xs text-slate-400">Direct module shortcuts</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            {QUICK_ACTIONS.map((action) => {
              const Icon = action.icon;
              return (
                <Link
                  key={action.label}
                  to={action.to}
                  className="group flex items-center gap-3 rounded-xl border border-slate-200/80 bg-white p-3 transition-all duration-150 hover:border-indigo-300 hover:bg-indigo-50/40 hover:shadow-xs"
                >
                  <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${action.cls}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-900 group-hover:text-indigo-800">
                      {action.label}
                    </p>
                    <p className="truncate text-[11px] text-slate-500">{action.sub}</p>
                  </div>
                </Link>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Overview KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard
          title="Total Students"
          value={kpis.totalStudents}
          subtitle={`${kpis.activeStudents} active students`}
          icon={Users}
          accent="indigo"
        />
        <StatCard
          title="Total Faculty"
          value={kpis.totalFaculty}
          subtitle={`${kpis.activeFaculty ?? kpis.totalFaculty} active staff`}
          icon={UserCheck}
          accent="navy"
        />
        <StatCard
          title="Departments"
          value={kpis.totalDepartments}
          subtitle={`${kpis.totalCourses} active courses`}
          icon={Building2}
          accent="sky"
        />
        <StatCard
          title="Subjects"
          value={kpis.totalSubjects}
          subtitle="Active curriculum"
          icon={BookOpen}
          accent="indigo"
        />
        <StatCard
          title="Attendance Rate"
          value={`${kpis.attendanceRate}%`}
          subtitle={`${kpis.totalAttendanceRecords ?? 0} logs tracked`}
          icon={CalendarCheck}
          accent="emerald"
        />
        <StatCard
          title="Fees Collected"
          value={formatCurrency(kpis.totalCollected)}
          subtitle={`${kpis.collectionRate ?? 0}% of ${formatCurrency(kpis.totalBilled)}`}
          icon={DollarSign}
          accent="amber"
        />
      </div>

      {/* Department Statistics & Attendance Analytics */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Department Statistics</CardTitle>
              <CardDescription>Students, faculty, and courses across active departments</CardDescription>
            </div>
            <Link to="/admin/departments" className="text-xs font-medium text-indigo-700 hover:underline">
              Manage departments
            </Link>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.departmentEnrollment}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fill: '#64748b', fontSize: 12 }} />
                <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#e2e8f0', fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="students" name="Students" fill="#3730a3" radius={[5, 5, 0, 0]} />
                <Bar dataKey="faculty" name="Faculty" fill="#0ea5e9" radius={[5, 5, 0, 0]} />
                <Bar dataKey="courses" name="Courses" fill="#10b981" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Attendance Distribution</CardTitle>
            <CardDescription>Breakdown across all recorded sessions</CardDescription>
          </CardHeader>
          <CardContent className="h-72 flex flex-col justify-between">
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={charts.attendanceDistribution || []}
                    dataKey="count"
                    nameKey="status"
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={72}
                    paddingAngle={3}
                  >
                    {(charts.attendanceDistribution || []).map((entry) => (
                      <Cell
                        key={entry.status}
                        fill={ATTENDANCE_COLORS[entry.status] || '#64748b'}
                      />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#e2e8f0', fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
              {(charts.attendanceDistribution || []).map((item) => (
                <div key={item.status} className="flex items-center justify-between text-xs px-1">
                  <span className="flex items-center gap-1.5 text-slate-600">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: ATTENDANCE_COLORS[item.status] || '#64748b' }}
                    />
                    {item.status}
                  </span>
                  <span className="font-semibold text-slate-900">{item.count}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Attendance Trend & Fee Collection Charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Daily Attendance Trend</CardTitle>
              <CardDescription>Attendance rate percentage across recent class dates</CardDescription>
            </div>
            <Link to="/admin/attendance" className="text-xs font-medium text-indigo-700 hover:underline">
              Attendance log
            </Link>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={charts.attendanceTrend}>
                <defs>
                  <linearGradient id="attGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#4f46e5" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 12 }} />
                <YAxis domain={[0, 100]} tick={{ fill: '#64748b', fontSize: 12 }} unit="%" />
                <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#e2e8f0', fontSize: 12 }} />
                <Area
                  type="monotone"
                  dataKey="rate"
                  name="Attendance %"
                  stroke="#4338ca"
                  strokeWidth={2.5}
                  fill="url(#attGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Fee Collection by Category</CardTitle>
              <CardDescription>
                {formatCurrency(kpis.totalCollected)} collected • {formatCurrency(kpis.feePending)} pending
              </CardDescription>
            </div>
            <Link to="/admin/fees" className="text-xs font-medium text-indigo-700 hover:underline">
              Manage fees
            </Link>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.feeBreakdown}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="category" tick={{ fill: '#64748b', fontSize: 11 }} />
                <YAxis tick={{ fill: '#64748b', fontSize: 11 }} />
                <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#e2e8f0', fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="collected" name="Collected ($)" stackId="a" fill="#10b981" />
                <Bar dataKey="pending" name="Pending ($)" stackId="a" fill="#f59e0b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Recent Activities, Recent Enrollments & Upcoming Exams */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Activities</CardTitle>
              <CardDescription>Live institutional events & updates</CardDescription>
            </div>
            <Link to="/admin/notifications" className="text-xs font-medium text-indigo-700 hover:underline">
              All notices
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {recentActivities.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">No recent activities recorded.</p>
            ) : (
              recentActivities.map((act) => {
                const cfg = ACTIVITY_META[act.type] || ACTIVITY_META.ANNOUNCEMENT;
                const Icon = cfg.icon;
                return (
                  <div
                    key={act.id}
                    className="flex items-start gap-3 rounded-lg border border-slate-100 bg-slate-50/50 p-3"
                  >
                    <div className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${cfg.cls}`}>
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-slate-900">{act.title}</p>
                      <p className="truncate text-[11px] text-slate-500">{act.detail}</p>
                      <p className="mt-1 text-[10px] text-slate-400">{formatDate(act.timestamp)}</p>
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Enrollments</CardTitle>
              <CardDescription>Newly registered students</CardDescription>
            </div>
            <Link to="/admin/students" className="text-xs font-medium text-indigo-700 hover:underline">
              View all
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {recentStudents.map((stu) => (
              <div
                key={stu._id}
                className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50/50 p-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">{stu.user?.name}</p>
                  <p className="truncate text-xs text-slate-500">
                    {stu.studentId} • {stu.course?.code} (Sem {stu.semester})
                  </p>
                </div>
                <Badge status={stu.status}>{stu.status}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Upcoming Examinations</CardTitle>
              <CardDescription>Scheduled assessments</CardDescription>
            </div>
            <Link to="/admin/examinations" className="text-xs font-medium text-indigo-700 hover:underline">
              Manage
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {upcomingExams.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">No upcoming exams scheduled.</p>
            ) : (
              upcomingExams.map((exam) => (
                <div
                  key={exam._id}
                  className="flex items-start justify-between rounded-lg border border-slate-100 p-3"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-900">{exam.title}</p>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                      <Clock className="h-3 w-3" />
                      {formatDate(exam.date)} • {exam.subject?.code}
                    </p>
                  </div>
                  <Badge status={exam.status}>{exam.status}</Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
