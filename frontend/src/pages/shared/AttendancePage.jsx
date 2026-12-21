import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  CalendarCheck,
  CheckCircle2,
  Trash2,
  Users,
  Pencil,
  Download,
  BarChart3,
  History,
  FileText,
  AlertTriangle,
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
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import {
  attendanceApi,
  departmentApi,
  courseApi,
  subjectApi,
  studentApi,
} from '@/services/edumanageApi';
import { PageHeader } from '@/components/common/PageHeader';
import { StatCard } from '@/components/common/StatCard';
import { Pagination } from '@/components/common/Pagination';
import { EmptyState } from '@/components/common/EmptyState';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { exportToCsv, formatDate } from '@/utils/formatters';

const SECTIONS = ['A', 'B', 'C', 'D'];
const SEMESTERS = [1, 2, 3, 4, 5, 6, 7, 8];

const triggerBlobDownload = (blobData, filename) => {
  const url = URL.createObjectURL(new Blob([blobData], { type: 'application/pdf' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

export function AttendancePage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const isStudent = user?.role === 'STUDENT';
  const isFaculty = user?.role === 'FACULTY';

  // Master dropdown options
  const [departments, setDepartments] = useState([]);
  const [courses, setCourses] = useState([]);
  const [subjects, setSubjects] = useState([]);

  // Student summary state
  const [summary, setSummary] = useState(null);

  // Staff Marking tab state + cohort filters
  const [markFilters, setMarkFilters] = useState({
    department: '',
    course: '',
    semester: '',
    section: 'A',
  });
  const [selectedSubject, setSelectedSubject] = useState('');
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [roster, setRoster] = useState([]);
  const [alreadyMarked, setAlreadyMarked] = useState(false);
  const [savingBulk, setSavingBulk] = useState(false);

  // Logs & Corrections tab state
  const [records, setRecords] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({
    page: 1,
    department: '',
    course: '',
    semester: '',
    section: '',
    subject: '',
    status: '',
    date: '',
  });

  // Edit / Correction Modal
  const [editRecord, setEditRecord] = useState(null);
  const [editStatus, setEditStatus] = useState('PRESENT');
  const [editRemarks, setEditRemarks] = useState('');
  const [editReason, setEditReason] = useState('');
  const [updatingRecord, setUpdatingRecord] = useState(false);

  // Audit log viewer modal
  const [auditRecord, setAuditRecord] = useState(null);

  // Report tab state
  const [reportFilters, setReportFilters] = useState({
    period: 'semester',
    date: new Date().toISOString().split('T')[0],
    month: new Date().toISOString().slice(0, 7),
    department: '',
    course: '',
    semester: '',
    section: '',
    subject: '',
  });
  const [reportRows, setReportRows] = useState([]);
  const [reportMeta, setReportMeta] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  // Filter subjects dynamically for Mark Daily Attendance tab
  const filteredMarkSubjects = useMemo(() => {
    return subjects.filter((s) => {
      const deptId = s.department?._id || s.department;
      const courseId = s.course?._id || s.course;
      if (markFilters.department && String(deptId) !== markFilters.department) return false;
      if (markFilters.course && String(courseId) !== markFilters.course) return false;
      if (markFilters.semester && Number(s.semester) !== Number(markFilters.semester)) return false;
      return true;
    });
  }, [subjects, markFilters]);

  useEffect(() => {
    if (
      filteredMarkSubjects.length > 0 &&
      !filteredMarkSubjects.some((s) => s._id === selectedSubject)
    ) {
      setSelectedSubject(filteredMarkSubjects[0]._id);
    } else if (filteredMarkSubjects.length === 0) {
      setSelectedSubject('');
    }
  }, [filteredMarkSubjects, selectedSubject]);

  useEffect(() => {
    if (isStudent) {
      attendanceApi.summary().then((res) => setSummary(res.data)).catch(() => {});
      subjectApi.list({ all: 'true' }).then((res) => setSubjects(res.data || [])).catch(() => {});
    } else {
      Promise.all([
        departmentApi.list({ all: 'true' }),
        courseApi.list({ all: 'true' }),
        subjectApi.list({ all: 'true', mine: isFaculty ? 'true' : undefined }),
      ])
        .then(([deptRes, courseRes, subRes]) => {
          setDepartments(deptRes.data || []);
          setCourses(courseRes.data || []);
          const subList = subRes.data || [];
          setSubjects(subList);
          if (subList.length > 0) setSelectedSubject(subList[0]._id);
        })
        .catch(() => {});
    }
  }, [isStudent, isFaculty]);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page: filters.page, limit: 12 };
      if (filters.department) params.department = filters.department;
      if (filters.course) params.course = filters.course;
      if (filters.semester) params.semester = filters.semester;
      if (filters.section) params.section = filters.section;
      if (filters.subject) params.subject = filters.subject;
      if (filters.status) params.status = filters.status;
      if (filters.date) params.date = filters.date;
      const res = await attendanceApi.list(params);
      setRecords(res.data || []);
      setMeta(res.meta);
    } catch (err) {
      toast.error('Failed to load attendance records', err.message);
    } finally {
      setLoading(false);
    }
  }, [filters, toast]);

  const loadClassReport = useCallback(async () => {
    if (isStudent) return;
    setReportLoading(true);
    try {
      const params = { period: reportFilters.period };
      if (reportFilters.period === 'daily' && reportFilters.date) params.date = reportFilters.date;
      if (reportFilters.period === 'monthly' && reportFilters.month) params.month = reportFilters.month;
      if (reportFilters.department) params.department = reportFilters.department;
      if (reportFilters.course) params.course = reportFilters.course;
      if (reportFilters.semester) params.semester = reportFilters.semester;
      if (reportFilters.section) params.section = reportFilters.section;
      if (reportFilters.subject) params.subject = reportFilters.subject;
      const res = await attendanceApi.report(params);
      setReportRows(res.data || []);
      setReportMeta(res.meta || null);
    } catch {
      // silent
    } finally {
      setReportLoading(false);
    }
  }, [isStudent, reportFilters]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    loadClassReport();
  }, [loadClassReport]);

  useEffect(() => {
    if (isStudent || !selectedSubject) {
      setRoster([]);
      setAlreadyMarked(false);
      return;
    }
    const sub = subjects.find((s) => s._id === selectedSubject);
    if (!sub) return;

    const loadRoster = async () => {
      try {
        const studentParams = {
          course: sub.course?._id || sub.course,
          semester: markFilters.semester || sub.semester,
          all: 'true',
        };
        if (markFilters.section) studentParams.section = markFilters.section;

        const existingParams = {
          subject: selectedSubject,
          date: selectedDate,
          all: 'true',
        };
        if (markFilters.section) existingParams.section = markFilters.section;

        const [stuRes, existingRes] = await Promise.all([
          studentApi.list(studentParams),
          attendanceApi.list(existingParams),
        ]);
        const existingList = existingRes.data || [];
        const existingMap = new Map(
          existingList.map((r) => [String(r.student?._id || r.student), r])
        );
        setAlreadyMarked(existingList.length > 0);
        const rows = (stuRes.data || []).map((stu) => {
          const prev = existingMap.get(String(stu._id));
          return {
            student: stu._id,
            studentId: stu.studentId,
            name: stu.user?.name,
            semester: stu.semester,
            section: stu.section || 'A',
            status: prev?.status || 'PRESENT',
            remarks: prev?.remarks || '',
          };
        });
        setRoster(rows);
      } catch (err) {
        toast.error('Failed to load student roster', err.message);
      }
    };
    loadRoster();
  }, [selectedSubject, selectedDate, markFilters.semester, markFilters.section, subjects, isStudent, toast]);

  const setAllStatus = (status) => {
    setRoster((prev) => prev.map((r) => ({ ...r, status })));
  };

  const updateRow = (studentId, field, value) => {
    setRoster((prev) =>
      prev.map((r) => (r.student === studentId ? { ...r, [field]: value } : r))
    );
  };

  const saveBulkAttendance = async () => {
    if (!selectedSubject || roster.length === 0) return;
    const sub = subjects.find((s) => s._id === selectedSubject);
    setSavingBulk(true);
    try {
      await attendanceApi.markBulk({
        subject: selectedSubject,
        course: sub.course?._id || sub.course,
        department: sub.department?._id || sub.department,
        semester: sub.semester,
        section: markFilters.section || 'A',
        date: selectedDate,
        records: roster.map((r) => ({
          student: r.student,
          status: r.status,
          remarks: r.remarks,
        })),
      });
      toast.success('Attendance saved', `Recorded attendance for ${roster.length} students.`);
      setAlreadyMarked(true);
      loadHistory();
      loadClassReport();
    } catch (err) {
      toast.error('Failed to save attendance', err.message);
    } finally {
      setSavingBulk(false);
    }
  };

  const openEditModal = (rec) => {
    setEditRecord(rec);
    setEditStatus(rec.status);
    setEditRemarks(rec.remarks || '');
    setEditReason('');
  };

  const saveRecordUpdate = async (e) => {
    e.preventDefault();
    if (!editRecord) return;
    if (editReason.trim().length < 3) {
      toast.error('Correction reason required', 'Enter a brief reason (at least 3 characters) for the audit log.');
      return;
    }
    setUpdatingRecord(true);
    try {
      await attendanceApi.update(editRecord._id, {
        status: editStatus,
        remarks: editRemarks,
        reason: editReason.trim(),
      });
      toast.success('Attendance corrected', 'Audit log entry recorded.');
      setEditRecord(null);
      loadHistory();
      loadClassReport();
    } catch (err) {
      toast.error('Correction failed', err.message);
    } finally {
      setUpdatingRecord(false);
    }
  };

  const handleDeleteRecord = async (id) => {
    try {
      await attendanceApi.remove(id);
      toast.success('Attendance record deleted');
      loadHistory();
      loadClassReport();
    } catch (err) {
      toast.error('Delete failed', err.message);
    }
  };

  const handleDownloadReportPdf = async () => {
    setDownloadingPdf(true);
    try {
      const params = { period: reportFilters.period };
      if (reportFilters.period === 'daily' && reportFilters.date) params.date = reportFilters.date;
      if (reportFilters.period === 'monthly' && reportFilters.month) params.month = reportFilters.month;
      if (reportFilters.department) params.department = reportFilters.department;
      if (reportFilters.course) params.course = reportFilters.course;
      if (reportFilters.semester) params.semester = reportFilters.semester;
      if (reportFilters.section) params.section = reportFilters.section;
      if (reportFilters.subject) params.subject = reportFilters.subject;
      const blob = await attendanceApi.downloadReportPdf(params);
      triggerBlobDownload(blob, `edumanage-attendance-${reportFilters.period}.pdf`);
      toast.success('PDF downloaded');
    } catch (err) {
      toast.error('Failed to download PDF', err.message);
    } finally {
      setDownloadingPdf(false);
    }
  };

  if (isStudent) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="My Attendance"
          description="Monitor your overall attendance percentage and subject-wise attendance logs."
        />

        {summary && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                title="Overall Attendance"
                value={`${summary.overall.overallPercentage}%`}
                subtitle={`${summary.overall.presentCount + summary.overall.lateCount} of ${summary.overall.totalClasses} classes`}
                icon={CalendarCheck}
                accent={summary.overall.overallPercentage >= 75 ? 'emerald' : 'rose'}
              />
              <StatCard title="Present" value={summary.overall.presentCount} icon={CheckCircle2} accent="indigo" />
              <StatCard title="Late" value={summary.overall.lateCount} icon={CalendarCheck} accent="amber" />
              <StatCard title="Absent" value={summary.overall.absentCount} icon={Users} accent="rose" />
            </div>

            {summary.bySubject.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle>Subject Attendance Percentage</CardTitle>
                  <CardDescription>75% minimum attendance target across enrolled subjects</CardDescription>
                </CardHeader>
                <CardContent className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={summary.bySubject}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="subjectCode" tick={{ fill: '#64748b', fontSize: 12 }} />
                      <YAxis domain={[0, 100]} unit="%" tick={{ fill: '#64748b', fontSize: 12 }} />
                      <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#e2e8f0', fontSize: 12 }} />
                      <Bar dataKey="percentage" name="Attendance %" fill="#4338ca" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            )}

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {summary.bySubject.map((sub) => (
                <Card key={sub.subjectId}>
                  <CardContent className="p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">
                        {sub.subjectCode}
                      </span>
                      <span
                        className={`text-sm font-bold ${
                          sub.percentage >= 75 ? 'text-emerald-700' : 'text-rose-600'
                        }`}
                      >
                        {sub.percentage}%
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-slate-900">{sub.subjectName}</p>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${
                          sub.percentage >= 75 ? 'bg-indigo-600' : 'bg-rose-500'
                        }`}
                        style={{ width: `${Math.min(100, sub.percentage)}%` }}
                      />
                    </div>
                    <p className="text-xs text-slate-500">
                      Present: {sub.present} • Late: {sub.late} • Absent: {sub.absent} (Total {sub.total})
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </>
        )}

        <Card className="p-4">
          <div className="grid gap-3 sm:grid-cols-4">
            <select
              className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
              value={filters.subject}
              onChange={(e) => setFilters((f) => ({ ...f, subject: e.target.value, page: 1 }))}
            >
              <option value="">All Subjects</option>
              {subjects.map((s) => (
                <option key={s._id} value={s._id}>{s.code} — {s.name}</option>
              ))}
            </select>
            <select
              className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
              value={filters.status}
              onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))}
            >
              <option value="">All Statuses</option>
              <option value="PRESENT">Present</option>
              <option value="ABSENT">Absent</option>
              <option value="LATE">Late</option>
              <option value="EXCUSED">Excused</option>
            </select>
            <Input
              type="date"
              value={filters.date}
              onChange={(e) => setFilters((f) => ({ ...f, date: e.target.value, page: 1 }))}
            />
            <Button
              variant="outline"
              onClick={() => setFilters({ page: 1, department: '', course: '', semester: '', section: '', subject: '', status: '', date: '' })}
            >
              Reset Filters
            </Button>
          </div>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle>Attendance Log</CardTitle>
          </CardHeader>
          {loading ? (
            <LoadingSpinner />
          ) : records.length === 0 ? (
            <div className="p-6"><EmptyState icon={CalendarCheck} title="No attendance records yet" /></div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Subject</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Remarks</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {records.map((r) => (
                    <TableRow key={r._id}>
                      <TableCell className="font-medium text-slate-800">{formatDate(r.date)}</TableCell>
                      <TableCell>
                        {r.subject?.code} — {r.subject?.name}
                      </TableCell>
                      <TableCell><Badge status={r.status}>{r.status}</Badge></TableCell>
                      <TableCell className="text-xs text-slate-500">{r.remarks || '—'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <Pagination meta={meta} onPageChange={(page) => setFilters((f) => ({ ...f, page }))} />
            </>
          )}
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendance Management"
        description="Mark daily attendance for assigned classes, maintain correction audit logs, and export daily/monthly/semester reports."
      />

      <Tabs defaultValue="mark">
        <TabsList>
          <TabsTrigger value="mark">Mark Daily Attendance</TabsTrigger>
          <TabsTrigger value="history">Attendance Logs & Corrections</TabsTrigger>
          <TabsTrigger value="report">Attendance Reports</TabsTrigger>
        </TabsList>

        <TabsContent value="mark" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Select Class Session</CardTitle>
              <CardDescription>Filter by Department, Course, Semester, Section, Subject, and Date</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
                <div className="space-y-1">
                  <Label className="text-xs">Department</Label>
                  <select
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                    value={markFilters.department}
                    onChange={(e) => setMarkFilters((f) => ({ ...f, department: e.target.value, course: '' }))}
                  >
                    <option value="">All Departments</option>
                    {departments.map((d) => (
                      <option key={d._id} value={d._id}>{d.code} — {d.name}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Course</Label>
                  <select
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                    value={markFilters.course}
                    onChange={(e) => setMarkFilters((f) => ({ ...f, course: e.target.value }))}
                  >
                    <option value="">All Courses</option>
                    {courses
                      .filter((c) => !markFilters.department || String(c.department?._id || c.department) === markFilters.department)
                      .map((c) => (
                        <option key={c._id} value={c._id}>{c.code} — {c.name}</option>
                      ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Semester</Label>
                  <select
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                    value={markFilters.semester}
                    onChange={(e) => setMarkFilters((f) => ({ ...f, semester: e.target.value }))}
                  >
                    <option value="">All Semesters</option>
                    {SEMESTERS.map((sem) => (
                      <option key={sem} value={sem}>Semester {sem}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Section</Label>
                  <select
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                    value={markFilters.section}
                    onChange={(e) => setMarkFilters((f) => ({ ...f, section: e.target.value }))}
                  >
                    <option value="">All Sections</option>
                    {SECTIONS.map((sec) => (
                      <option key={sec} value={sec}>Section {sec}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Subject</Label>
                  <select
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                    value={selectedSubject}
                    onChange={(e) => setSelectedSubject(e.target.value)}
                  >
                    {filteredMarkSubjects.length === 0 ? (
                      <option value="">No matching subjects</option>
                    ) : (
                      filteredMarkSubjects.map((s) => (
                        <option key={s._id} value={s._id}>
                          {s.code} — {s.name} (Sem {s.semester})
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Date</Label>
                  <Input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                  />
                </div>
              </div>

              {alreadyMarked && (
                <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
                  <div>
                    <p className="font-semibold">Attendance already recorded for this session & date</p>
                    <p>
                      Duplicate submissions are blocked to protect data integrity. Use{' '}
                      <span className="font-semibold">Attendance Logs & Corrections</span> to update any individual record with an audit reason.
                    </p>
                  </div>
                </div>
              )}

              {roster.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-slate-500">Quick mark all:</span>
                    <Button size="sm" variant="outline" disabled={alreadyMarked} onClick={() => setAllStatus('PRESENT')}>All Present</Button>
                    <Button size="sm" variant="outline" disabled={alreadyMarked} onClick={() => setAllStatus('LATE')}>All Late</Button>
                    <Button size="sm" variant="outline" disabled={alreadyMarked} onClick={() => setAllStatus('ABSENT')}>All Absent</Button>
                  </div>
                  <Button onClick={saveBulkAttendance} disabled={savingBulk || alreadyMarked}>
                    {savingBulk
                      ? 'Saving...'
                      : alreadyMarked
                      ? 'Already Submitted'
                      : `Save Attendance (${roster.length} Students)`}
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="overflow-hidden">
            {roster.length === 0 ? (
              <div className="p-6">
                <EmptyState icon={Users} title="No students found for the selected subject, semester & section" />
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Student ID</TableHead>
                    <TableHead>Student Name</TableHead>
                    <TableHead>Sem / Sec</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Remarks</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {roster.map((row) => (
                    <TableRow key={row.student}>
                      <TableCell className="font-mono text-xs font-semibold text-indigo-700">
                        {row.studentId}
                      </TableCell>
                      <TableCell className="font-medium text-slate-900">{row.name}</TableCell>
                      <TableCell className="text-xs text-slate-600">Sem {row.semester} • {row.section}</TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1.5">
                          {['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'].map((st) => (
                            <button
                              key={st}
                              type="button"
                              disabled={alreadyMarked}
                              onClick={() => updateRow(row.student, 'status', st)}
                              className={`rounded-md px-2.5 py-1 text-xs font-medium border transition-colors ${
                                row.status === st
                                  ? st === 'PRESENT'
                                    ? 'bg-emerald-600 text-white border-emerald-600'
                                    : st === 'ABSENT'
                                    ? 'bg-rose-600 text-white border-rose-600'
                                    : st === 'LATE'
                                    ? 'bg-amber-500 text-white border-amber-500'
                                    : 'bg-sky-600 text-white border-sky-600'
                                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                              } ${alreadyMarked ? 'opacity-70 cursor-not-allowed' : ''}`}
                            >
                              {st}
                            </button>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Input
                          placeholder="Optional note..."
                          disabled={alreadyMarked}
                          value={row.remarks}
                          onChange={(e) => updateRow(row.student, 'remarks', e.target.value)}
                          className="h-8 text-xs"
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="history" className="space-y-4">
          <Card className="p-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <select
                className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                value={filters.department}
                onChange={(e) => setFilters((f) => ({ ...f, department: e.target.value, course: '', page: 1 }))}
              >
                <option value="">All Departments</option>
                {departments.map((d) => (
                  <option key={d._id} value={d._id}>{d.code} — {d.name}</option>
                ))}
              </select>
              <select
                className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                value={filters.course}
                onChange={(e) => setFilters((f) => ({ ...f, course: e.target.value, page: 1 }))}
              >
                <option value="">All Courses</option>
                {courses
                  .filter((c) => !filters.department || String(c.department?._id || c.department) === filters.department)
                  .map((c) => (
                    <option key={c._id} value={c._id}>{c.code} — {c.name}</option>
                  ))}
              </select>
              <select
                className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                value={filters.semester}
                onChange={(e) => setFilters((f) => ({ ...f, semester: e.target.value, page: 1 }))}
              >
                <option value="">All Semesters</option>
                {SEMESTERS.map((sem) => (
                  <option key={sem} value={sem}>Semester {sem}</option>
                ))}
              </select>
              <select
                className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                value={filters.section}
                onChange={(e) => setFilters((f) => ({ ...f, section: e.target.value, page: 1 }))}
              >
                <option value="">All Sections</option>
                {SECTIONS.map((sec) => (
                  <option key={sec} value={sec}>Section {sec}</option>
                ))}
              </select>
              <select
                className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                value={filters.subject}
                onChange={(e) => setFilters((f) => ({ ...f, subject: e.target.value, page: 1 }))}
              >
                <option value="">All Subjects</option>
                {subjects.map((s) => (
                  <option key={s._id} value={s._id}>{s.code} — {s.name}</option>
                ))}
              </select>
              <select
                className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                value={filters.status}
                onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))}
              >
                <option value="">All Statuses</option>
                <option value="PRESENT">Present</option>
                <option value="ABSENT">Absent</option>
                <option value="LATE">Late</option>
                <option value="EXCUSED">Excused</option>
              </select>
              <Input
                type="date"
                value={filters.date}
                onChange={(e) => setFilters((f) => ({ ...f, date: e.target.value, page: 1 }))}
                title="Exact Date"
              />
              <Button
                variant="outline"
                onClick={() =>
                  setFilters({
                    page: 1,
                    department: '',
                    course: '',
                    semester: '',
                    section: '',
                    subject: '',
                    status: '',
                    date: '',
                  })
                }
              >
                Reset All Filters
              </Button>
            </div>
          </Card>

          <Card className="overflow-hidden">
            {loading ? (
              <LoadingSpinner />
            ) : records.length === 0 ? (
              <div className="p-6"><EmptyState icon={CalendarCheck} title="No attendance records found" /></div>
            ) : (
              <>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Student</TableHead>
                      <TableHead>Subject</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Audit Trail</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {records.map((r) => (
                      <TableRow key={r._id}>
                        <TableCell className="text-sm font-medium">{formatDate(r.date)}</TableCell>
                        <TableCell>
                          <p className="text-sm font-medium text-slate-900">{r.student?.user?.name}</p>
                          <p className="text-xs text-slate-500">
                            {r.student?.studentId} • Sem {r.semester || r.student?.semester} Sec {r.section || 'A'}
                          </p>
                        </TableCell>
                        <TableCell className="text-sm text-slate-700">{r.subject?.code} — {r.subject?.name}</TableCell>
                        <TableCell>
                          <Badge status={r.status}>{r.status}</Badge>
                          {r.remarks && <p className="text-xs text-slate-500 mt-0.5">{r.remarks}</p>}
                        </TableCell>
                        <TableCell>
                          {r.auditLogs && r.auditLogs.length > 0 ? (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setAuditRecord(r)}
                              className="h-7 text-xs"
                            >
                              <History className="h-3.5 w-3.5 text-indigo-600" />
                              {r.auditLogs.length} edit{r.auditLogs.length > 1 ? 's' : ''}
                            </Button>
                          ) : (
                            <span className="text-xs text-slate-400">Original</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right space-x-1">
                          <Button variant="ghost" size="icon" onClick={() => openEditModal(r)} title="Correct Attendance">
                            <Pencil className="h-4 w-4 text-indigo-600" />
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => handleDeleteRecord(r._id)} title="Delete">
                            <Trash2 className="h-4 w-4 text-rose-600" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <Pagination meta={meta} onPageChange={(page) => setFilters((f) => ({ ...f, page }))} />
              </>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="report" className="space-y-4">
          <Card className="p-4 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-5 w-5 text-indigo-600" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    {reportMeta?.periodLabel || 'Attendance Summary Report'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Generate Daily, Monthly, or Semester reports across any cohort
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={reportRows.length === 0}
                  onClick={() => exportToCsv(`attendance-${reportFilters.period}-report`, reportRows)}
                >
                  <Download className="h-4 w-4" />
                  Export CSV
                </Button>
                <Button
                  size="sm"
                  disabled={reportRows.length === 0 || downloadingPdf}
                  onClick={handleDownloadReportPdf}
                >
                  <FileText className="h-4 w-4" />
                  {downloadingPdf ? 'Generating PDF...' : 'Download PDF Report'}
                </Button>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 border-t border-slate-100 pt-3">
              <div className="space-y-1">
                <Label className="text-xs">Report Period</Label>
                <select
                  className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                  value={reportFilters.period}
                  onChange={(e) => setReportFilters((f) => ({ ...f, period: e.target.value }))}
                >
                  <option value="daily">Daily Report</option>
                  <option value="monthly">Monthly Report</option>
                  <option value="semester">Semester Report</option>
                </select>
              </div>

              {reportFilters.period === 'daily' && (
                <div className="space-y-1">
                  <Label className="text-xs">Date</Label>
                  <Input
                    type="date"
                    value={reportFilters.date}
                    onChange={(e) => setReportFilters((f) => ({ ...f, date: e.target.value }))}
                  />
                </div>
              )}

              {reportFilters.period === 'monthly' && (
                <div className="space-y-1">
                  <Label className="text-xs">Month</Label>
                  <Input
                    type="month"
                    value={reportFilters.month}
                    onChange={(e) => setReportFilters((f) => ({ ...f, month: e.target.value }))}
                  />
                </div>
              )}

              <div className="space-y-1">
                <Label className="text-xs">Department</Label>
                <select
                  className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                  value={reportFilters.department}
                  onChange={(e) => setReportFilters((f) => ({ ...f, department: e.target.value, course: '' }))}
                >
                  <option value="">All Departments</option>
                  {departments.map((d) => (
                    <option key={d._id} value={d._id}>{d.code} — {d.name}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Course</Label>
                <select
                  className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                  value={reportFilters.course}
                  onChange={(e) => setReportFilters((f) => ({ ...f, course: e.target.value }))}
                >
                  <option value="">All Courses</option>
                  {courses
                    .filter((c) => !reportFilters.department || String(c.department?._id || c.department) === reportFilters.department)
                    .map((c) => (
                      <option key={c._id} value={c._id}>{c.code} — {c.name}</option>
                    ))}
                </select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Semester</Label>
                <select
                  className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                  value={reportFilters.semester}
                  onChange={(e) => setReportFilters((f) => ({ ...f, semester: e.target.value }))}
                >
                  <option value="">All Semesters</option>
                  {SEMESTERS.map((sem) => (
                    <option key={sem} value={sem}>Semester {sem}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Section</Label>
                <select
                  className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                  value={reportFilters.section}
                  onChange={(e) => setReportFilters((f) => ({ ...f, section: e.target.value }))}
                >
                  <option value="">All Sections</option>
                  {SECTIONS.map((sec) => (
                    <option key={sec} value={sec}>Section {sec}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Subject</Label>
                <select
                  className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                  value={reportFilters.subject}
                  onChange={(e) => setReportFilters((f) => ({ ...f, subject: e.target.value }))}
                >
                  <option value="">All Assigned Subjects</option>
                  {subjects.map((s) => (
                    <option key={s._id} value={s._id}>{s.code} — {s.name}</option>
                  ))}
                </select>
              </div>
            </div>
          </Card>

          <Card className="overflow-hidden">
            {reportLoading ? (
              <LoadingSpinner label="Generating attendance report..." />
            ) : reportRows.length === 0 ? (
              <div className="p-6"><EmptyState icon={Users} title="No attendance data for this period & filter" /></div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Student ID</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Sem / Sec</TableHead>
                    <TableHead>Present</TableHead>
                    <TableHead>Late</TableHead>
                    <TableHead>Absent</TableHead>
                    <TableHead>Total Sessions</TableHead>
                    <TableHead>Attendance %</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {reportRows.map((row) => (
                    <TableRow key={row.studentId}>
                      <TableCell className="font-mono text-xs font-semibold text-indigo-700">{row.studentId}</TableCell>
                      <TableCell className="font-medium text-slate-900">{row.name}</TableCell>
                      <TableCell className="text-xs text-slate-600">Sem {row.semester} • {row.section || 'A'}</TableCell>
                      <TableCell className="text-emerald-700 font-medium">{row.present}</TableCell>
                      <TableCell className="text-amber-700">{row.late}</TableCell>
                      <TableCell className="text-rose-700">{row.absent}</TableCell>
                      <TableCell>{row.total}</TableCell>
                      <TableCell>
                        <Badge status={row.percentage >= 75 ? 'PRESENT' : 'ABSENT'}>
                          {row.percentage}%
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>
        </TabsContent>
      </Tabs>

      {/* Correct Attendance Modal (Requires Audit Reason) */}
      <Dialog open={!!editRecord} onOpenChange={(o) => !o && setEditRecord(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Correct Attendance Record</DialogTitle>
          </DialogHeader>
          <form onSubmit={saveRecordUpdate} className="space-y-4">
            <p className="text-xs text-slate-500">
              {editRecord?.student?.user?.name} ({editRecord?.student?.studentId}) •{' '}
              {editRecord?.subject?.code} • {formatDate(editRecord?.date)}
            </p>
            <div className="space-y-1.5">
              <Label>Status</Label>
              <select
                className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value)}
              >
                <option value="PRESENT">Present</option>
                <option value="ABSENT">Absent</option>
                <option value="LATE">Late</option>
                <option value="EXCUSED">Excused</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Correction Reason <span className="text-rose-600">*</span></Label>
              <Input
                required
                minLength={3}
                placeholder="e.g., Medical note submitted, biometric sync correction..."
                value={editReason}
                onChange={(e) => setEditReason(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Remarks</Label>
              <Input value={editRemarks} onChange={(e) => setEditRemarks(e.target.value)} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditRecord(null)}>Cancel</Button>
              <Button type="submit" disabled={updatingRecord}>{updatingRecord ? 'Saving...' : 'Save Correction'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Audit History Modal */}
      <Dialog open={!!auditRecord} onOpenChange={(o) => !o && setAuditRecord(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Attendance Correction Audit Trail</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 max-h-80 overflow-y-auto">
            <p className="text-xs text-slate-500">
              {auditRecord?.student?.user?.name} ({auditRecord?.student?.studentId}) • {auditRecord?.subject?.code} • {formatDate(auditRecord?.date)}
            </p>
            {(auditRecord?.auditLogs || []).map((log, idx) => (
              <div key={idx} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-800">
                    {log.previousStatus} → {log.newStatus}
                  </span>
                  <span className="text-slate-500">{formatDate(log.correctedAt)}</span>
                </div>
                <p className="text-slate-700"><span className="font-medium">Reason:</span> {log.reason}</p>
                {log.correctedBy && (
                  <p className="text-slate-500">
                    Corrected by {log.correctedBy.name} ({log.correctedBy.role})
                  </p>
                )}
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAuditRecord(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
