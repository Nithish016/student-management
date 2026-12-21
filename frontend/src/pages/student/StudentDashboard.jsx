import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarCheck,
  Award,
  CreditCard,
  BookOpen,
  ArrowUpRight,
  Clock,
  FileText,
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
  LineChart,
  Line,
} from 'recharts';
import { analyticsApi } from '@/services/edumanageApi';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { PageHeader } from '@/components/common/PageHeader';
import { StatCard } from '@/components/common/StatCard';
import { ProfileCard } from '@/components/common/ProfileCard';
import { ChartCard } from '@/components/common/ChartCard';
import { DashboardSkeleton } from '@/components/common/SkeletonLoader';
import { ErrorState } from '@/components/common/ErrorState';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatCurrency, formatDate } from '@/utils/formatters';

export function StudentDashboard() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await analyticsApi.studentDashboard();
      setData(res.data);
    } catch (err) {
      setError(err.message || 'Could not load student portal.');
      toast.error('Failed to load dashboard', err.message);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (loading) return <DashboardSkeleton cards={4} />;
  if (error || !data) {
    return (
      <ErrorState
        title="Student portal unavailable"
        message={error}
        onRetry={loadDashboard}
      />
    );
  }

  const {
    student,
    kpis,
    charts,
    upcomingTimetable = [],
    assignmentDeadlines = [],
    recentNotifications = [],
    recentMarks = [],
    pendingFeeInvoices = [],
  } = data;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome back, ${student.user?.name || user?.name}`}
        description="Track your attendance, class schedule, assignment deadlines, exam results, and fee status."
        actions={
          <Link to="/student/fees">
            <Button size="sm">
              Fees & Receipts
              <ArrowUpRight className="h-4 w-4" />
            </Button>
          </Link>
        }
      />

      <ProfileCard
        user={student.user || user}
        subtitle={`${student.course?.name} • Batch ${student.batch}`}
        code={student.studentId}
        department={student.department?.name}
        status={student.status}
        meta={[
          { label: 'Semester', value: `Semester ${student.semester}` },
          { label: 'Section', value: `Section ${student.section || 'A'}` },
        ]}
      />

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Attendance"
          value={`${kpis.attendancePercentage}%`}
          subtitle={`${kpis.attendedClasses} of ${kpis.totalClasses} classes`}
          icon={CalendarCheck}
          accent={kpis.attendancePercentage >= 75 ? 'emerald' : 'rose'}
        />
        <StatCard
          title="Average Score"
          value={`${kpis.averageMarks}%`}
          subtitle={`Across ${kpis.examsTaken} published exams`}
          icon={Award}
          accent="indigo"
        />
        <StatCard
          title="Fee Status"
          value={kpis.pendingFees > 0 ? formatCurrency(kpis.pendingFees) : 'Settled'}
          subtitle={`Paid ${formatCurrency(kpis.paidFees)} of ${formatCurrency(kpis.totalFees)}`}
          icon={CreditCard}
          accent={kpis.pendingFees > 0 ? 'amber' : 'emerald'}
        />
        <StatCard
          title="Current Subjects"
          value={kpis.currentSubjectsCount}
          subtitle={`Semester ${student.semester}`}
          icon={BookOpen}
          accent="sky"
        />
      </div>

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <ChartCard
          title="Subject-Wise Attendance"
          description="Minimum 75% recommended per subject"
          isEmpty={!charts.subjectAttendance?.length}
          heightClass="h-64"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={charts.subjectAttendance}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="code" tick={{ fill: '#64748b', fontSize: 12 }} />
              <YAxis domain={[0, 100]} unit="%" tick={{ fill: '#64748b', fontSize: 12 }} />
              <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#e2e8f0', fontSize: 12 }} />
              <Bar dataKey="percentage" name="Attendance %" fill="#4338ca" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Examination Results Trend"
          description="Percentage scored across published examinations"
          isEmpty={!charts.marksTrend?.length}
          heightClass="h-64"
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={charts.marksTrend}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="exam" tick={{ fill: '#64748b', fontSize: 12 }} />
              <YAxis domain={[0, 100]} unit="%" tick={{ fill: '#64748b', fontSize: 12 }} />
              <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#e2e8f0', fontSize: 12 }} />
              <Line
                type="monotone"
                dataKey="percentage"
                name="Score %"
                stroke="#0f172a"
                strokeWidth={2.5}
                dot={{ r: 4, fill: '#4338ca' }}
              />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Upcoming Timetable & Assignment Deadlines */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-indigo-600" />
                Upcoming Timetable
              </CardTitle>
              <CardDescription>Weekly classes for Semester {student.semester} (Section {student.section || 'A'})</CardDescription>
            </div>
            <Link to="/student/timetable">
              <Button variant="outline" size="sm">Weekly View</Button>
            </Link>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {upcomingTimetable.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">No timetable slots published yet.</p>
            ) : (
              upcomingTimetable.map((slot) => (
                <div
                  key={slot._id}
                  className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50/50 p-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {slot.subjectId?.code} — {slot.subjectId?.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {slot.dayOfWeek} • {slot.startTime}–{slot.endTime} • {slot.facultyId?.user?.name || 'Faculty'}
                    </p>
                  </div>
                  <Badge variant="secondary">Room {slot.roomNumber}</Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-amber-600" />
                Assignment Deadlines
              </CardTitle>
              <CardDescription>Published coursework & submission status</CardDescription>
            </div>
            <Link to="/student/assignments">
              <Button variant="outline" size="sm">View All</Button>
            </Link>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {assignmentDeadlines.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">No active assignments.</p>
            ) : (
              assignmentDeadlines.map((a) => (
                <Link
                  key={a._id}
                  to={`/student/assignments/${a._id}`}
                  className="flex items-center justify-between rounded-lg border border-slate-100 p-3 hover:border-indigo-200 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">{a.title}</p>
                    <p className="text-xs text-slate-500">
                      {a.subjectId?.code} • Due {formatDate(a.dueDate)} • Max {a.maxMarks}
                    </p>
                  </div>
                  <Badge
                    status={
                      a.submissionStatus === 'GRADED'
                        ? 'PAID'
                        : a.submissionStatus === 'SUBMITTED'
                        ? 'SCHEDULED'
                        : 'PENDING'
                    }
                  >
                    {a.submissionStatus === 'GRADED' && a.marksAwarded !== null
                      ? `GRADED (${a.marksAwarded}/${a.maxMarks})`
                      : a.submissionStatus}
                  </Badge>
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Exam Results, Fee Status & Recent Notifications */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Results</CardTitle>
              <CardDescription>Latest published grades</CardDescription>
            </div>
            <Link to="/student/marks" className="text-xs font-medium text-indigo-700 hover:underline">
              All results
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {recentMarks.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">No published results yet.</p>
            ) : (
              recentMarks.map((m) => (
                <div key={m._id} className="flex items-center justify-between rounded-lg border border-slate-100 p-3">
                  <div>
                    <p className="text-sm font-medium text-slate-900">{m.subject?.name}</p>
                    <p className="text-xs text-slate-500">
                      {m.examination?.title} • {m.marksObtained}/{m.maxMarks}
                    </p>
                  </div>
                  <Badge status={m.status}>
                    {m.grade} ({m.percentage}%)
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Fee Status</CardTitle>
              <CardDescription>Pending & overdue invoices</CardDescription>
            </div>
            <Link to="/student/fees" className="text-xs font-medium text-indigo-700 hover:underline">
              View invoices
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {pendingFeeInvoices.length === 0 ? (
              <p className="py-6 text-center text-sm text-emerald-700 font-medium">All fees are settled!</p>
            ) : (
              pendingFeeInvoices.map((f) => (
                <div key={f._id} className="flex items-center justify-between rounded-lg border border-slate-100 p-3">
                  <div>
                    <p className="text-sm font-medium text-slate-900">{f.invoiceNumber} • {f.feeType}</p>
                    <p className="text-xs text-slate-500">Due {formatDate(f.dueDate)}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-slate-900">{formatCurrency(f.amount - f.paidAmount)}</p>
                    <Badge status={f.status}>{f.status}</Badge>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-indigo-600" />
                Recent Notifications
              </CardTitle>
              <CardDescription>Announcements & alerts</CardDescription>
            </div>
            <Link to="/student/notifications" className="text-xs font-medium text-indigo-700 hover:underline">
              View all
            </Link>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {recentNotifications.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">No recent notifications.</p>
            ) : (
              recentNotifications.map((n) => (
                <div key={n._id} className="rounded-lg border border-slate-100 bg-slate-50/50 p-3">
                  <p className="text-xs font-semibold text-slate-900">{n.title}</p>
                  <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-500">{n.message}</p>
                  <p className="mt-1 text-[10px] text-slate-400">{formatDate(n.createdAt)}</p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
