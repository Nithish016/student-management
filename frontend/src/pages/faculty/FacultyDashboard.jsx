import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  Users,
  CalendarCheck,
  ClipboardList,
  ArrowRight,
  Clock,
  FileText,
  Inbox,
  CheckCircle2,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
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
import { formatDate } from '@/utils/formatters';

export function FacultyDashboard() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await analyticsApi.facultyDashboard();
      setData(res.data);
    } catch (err) {
      setError(err.message || 'Could not load faculty workspace.');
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
        title="Faculty dashboard unavailable"
        message={error}
        onRetry={loadDashboard}
      />
    );
  }

  const {
    faculty,
    kpis,
    assignedSubjects = [],
    subjectAttendanceChart = [],
    todayTimetable = [],
    isTodaySchedule,
    todayDay,
    pendingAssignments = [],
    recentSubmissions = [],
  } = data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Faculty Teaching Workspace"
        description="Monitor assigned classes, daily schedule, attendance rates, and student assignment submissions."
        actions={
          <>
            <Link to="/faculty/attendance">
              <Button variant="outline" size="sm">
                <CalendarCheck className="h-4 w-4" />
                Quick Mark Attendance
              </Button>
            </Link>
            <Link to="/faculty/examinations">
              <Button size="sm">
                Enter Marks
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </>
        }
      />

      <ProfileCard
        user={faculty.user || user}
        subtitle={`${faculty.designation} • ${faculty.specialization || 'Teaching Faculty'}`}
        code={faculty.employeeId}
        department={faculty.department?.name}
        status={faculty.status}
        meta={[
          { label: 'Office', value: faculty.officeLocation || 'Faculty Block' },
          { label: 'Assigned Classes', value: `${kpis.assignedClassesCount ?? 0} Programs` },
        ]}
      />

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Assigned Subjects"
          value={kpis.assignedSubjectsCount}
          subtitle={`${kpis.assignedClassesCount ?? 0} degree classes`}
          icon={BookOpen}
          accent="indigo"
        />
        <StatCard
          title="Assigned Students"
          value={kpis.assignedStudentsCount}
          subtitle="Enrolled across classes"
          icon={Users}
          accent="navy"
        />
        <StatCard
          title="Attendance Overview"
          value={`${kpis.averageAttendance}%`}
          subtitle="Average across subjects"
          icon={CalendarCheck}
          accent="emerald"
        />
        <StatCard
          title="Active Assignments"
          value={kpis.pendingAssignmentsCount ?? pendingAssignments.length}
          subtitle={`${kpis.upcomingExamsCount} scheduled exams`}
          icon={ClipboardList}
          accent="amber"
        />
      </div>

      {/* Today's Timetable & Attendance Chart */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>{isTodaySchedule ? `Today's Timetable (${todayDay})` : 'Upcoming Class Schedule'}</CardTitle>
              <CardDescription>Your assigned teaching sessions and lecture rooms</CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Link to="/faculty/timetable">
                <Button variant="ghost" size="sm">Full Timetable</Button>
              </Link>
              <Link to="/faculty/attendance">
                <Button variant="outline" size="sm">Take Attendance</Button>
              </Link>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {todayTimetable.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">No timetable slots assigned yet.</p>
            ) : (
              todayTimetable.map((slot) => (
                <div
                  key={slot._id}
                  className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 p-3.5"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {slot.subjectId?.code} — {slot.subjectId?.name}
                    </p>
                    <p className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                      <Clock className="h-3.5 w-3.5 text-indigo-600" />
                      {slot.dayOfWeek} • {slot.startTime}–{slot.endTime} • Room {slot.roomNumber}
                    </p>
                  </div>
                  <Badge variant="secondary">
                    {slot.courseId?.code} • Sem {slot.semester} ({slot.section})
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <ChartCard
          title="Attendance Overview by Subject"
          description="Average attendance percentage across your assigned subjects"
          isEmpty={subjectAttendanceChart.length === 0}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={subjectAttendanceChart}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="code" tick={{ fill: '#64748b', fontSize: 12 }} />
              <YAxis domain={[0, 100]} unit="%" tick={{ fill: '#64748b', fontSize: 12 }} />
              <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#e2e8f0', fontSize: 12 }} />
              <Bar dataKey="attendanceRate" name="Attendance %" fill="#4338ca" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Assigned Subjects, Pending Assignments & Recent Submissions */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Assigned Classes & Subjects</CardTitle>
            <CardDescription>Active teaching load</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {assignedSubjects.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">No subjects assigned yet.</p>
            ) : (
              assignedSubjects.map((sub) => (
                <div
                  key={sub._id}
                  className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50/60 p-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {sub.code} — {sub.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {sub.course?.name} • Sem {sub.semester} • {sub.credits} Cr
                    </p>
                  </div>
                  <Link to="/faculty/attendance">
                    <Button variant="ghost" size="sm">Mark</Button>
                  </Link>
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
                Pending Assignments
              </CardTitle>
              <CardDescription>Published coursework deadlines</CardDescription>
            </div>
            <Link to="/faculty/assignments">
              <Button variant="ghost" size="sm">Manage</Button>
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {pendingAssignments.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">No active assignments.</p>
            ) : (
              pendingAssignments.map((a) => (
                <Link
                  key={a._id}
                  to={`/faculty/assignments/${a._id}`}
                  className="block rounded-lg border border-slate-100 p-3 hover:border-indigo-200 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900">{a.title}</p>
                    <Badge variant="secondary">{a.subjectId?.code}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Due {formatDate(a.dueDate)} • Max {a.maxMarks} marks
                  </p>
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Inbox className="h-4 w-4 text-indigo-600" />
              Recent Submissions
            </CardTitle>
            <CardDescription>Latest student assignment uploads</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {recentSubmissions.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">No student submissions yet.</p>
            ) : (
              recentSubmissions.map((s) => (
                <div key={s._id} className="flex items-center justify-between rounded-lg border border-slate-100 p-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">
                      {s.studentId?.user?.name} ({s.studentId?.studentId})
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {s.assignmentId?.title} • {formatDate(s.submittedAt)}
                    </p>
                  </div>
                  <Badge status={s.status === 'GRADED' ? 'PAID' : 'SCHEDULED'}>
                    {s.status === 'GRADED' ? (
                      <span className="inline-flex items-center gap-1">
                        <CheckCircle2 className="h-3 w-3" /> {s.marks}/{s.assignmentId?.maxMarks}
                      </span>
                    ) : (
                      s.status
                    )}
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
