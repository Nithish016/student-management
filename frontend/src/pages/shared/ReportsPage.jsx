import React, { useEffect, useState, useCallback } from 'react';
import {
  Download,
  AlertTriangle,
  BarChart3,
  FileText,
  Users,
  UserCheck,
  Building2,
  CalendarCheck,
  CreditCard,
  GraduationCap,
  Award,
  FolderKanban,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  analyticsApi,
  reportPdfApi,
  departmentApi,
  subjectApi,
  assignmentApi,
} from '@/services/edumanageApi';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { PageHeader } from '@/components/common/PageHeader';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';
import { ErrorState } from '@/components/common/ErrorState';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { exportToCsv, formatCurrency } from '@/utils/formatters';

const savePdfBlob = (blobData, filename) => {
  const url = URL.createObjectURL(new Blob([blobData], { type: 'application/pdf' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

export function ReportsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const isAdmin = user?.role === 'ADMIN';
  const isFaculty = user?.role === 'FACULTY';
  const isStudent = user?.role === 'STUDENT';

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(!isStudent);
  const [error, setError] = useState('');
  const [downloadingKey, setDownloadingKey] = useState('');

  // Optional scoping filters for PDF downloads
  const [departments, setDepartments] = useState([]);
  const [adminDeptFilter, setAdminDeptFilter] = useState('');

  const [facultySubjects, setFacultySubjects] = useState([]);
  const [facultyAssignments, setFacultyAssignments] = useState([]);
  const [selectedSubjectId, setSelectedSubjectId] = useState('');
  const [selectedAssignmentId, setSelectedAssignmentId] = useState('');

  const loadReports = useCallback(async () => {
    if (isStudent) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await analyticsApi.reports();
      setData(res.data);
    } catch (err) {
      setError(err.message || 'Could not load institutional analytics.');
      toast.error('Failed to load reports', err.message);
    } finally {
      setLoading(false);
    }
  }, [isStudent, toast]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  useEffect(() => {
    if (isAdmin) {
      departmentApi.list({ all: 'true' }).then((r) => setDepartments(r.data || [])).catch(() => {});
    } else if (isFaculty) {
      Promise.all([
        subjectApi.list({ all: 'true', mine: 'true' }),
        assignmentApi.list({ all: 'true' }),
      ])
        .then(([subRes, assignRes]) => {
          setFacultySubjects(subRes.data || []);
          setFacultyAssignments(assignRes.data || []);
        })
        .catch(() => {});
    }
  }, [isAdmin, isFaculty]);

  const handleDownloadPdf = async (key, filename, fetcher) => {
    setDownloadingKey(key);
    try {
      const blob = await fetcher();
      savePdfBlob(blob, filename);
      toast.success('PDF Report Downloaded', filename);
    } catch (err) {
      toast.error('PDF generation failed', err.message);
    } finally {
      setDownloadingKey('');
    }
  };

  const adminPdfCards = [
    {
      key: 'admin-students',
      title: 'Complete Student List',
      description: 'Full roster with IDs, department, course, semester, and account status.',
      icon: Users,
      filename: 'edumanage-student-list.pdf',
      run: () => reportPdfApi.adminStudents(adminDeptFilter ? { department: adminDeptFilter } : {}),
    },
    {
      key: 'admin-faculty',
      title: 'Faculty Directory',
      description: 'Complete faculty list, designations, departments, and assigned subjects.',
      icon: UserCheck,
      filename: 'edumanage-faculty-list.pdf',
      run: () => reportPdfApi.adminFaculty(adminDeptFilter ? { department: adminDeptFilter } : {}),
    },
    {
      key: 'admin-departments',
      title: 'Department Report',
      description: 'HOD assignments, courses, subjects, students, and faculty counts per department.',
      icon: Building2,
      filename: 'edumanage-department-report.pdf',
      run: () => reportPdfApi.adminDepartments(),
    },
    {
      key: 'admin-attendance',
      title: 'Attendance Report',
      description: 'Institutional attendance percentages, present/late/absent counts, and alerts.',
      icon: CalendarCheck,
      filename: 'edumanage-attendance-report.pdf',
      run: () => reportPdfApi.adminAttendance(adminDeptFilter ? { department: adminDeptFilter } : {}),
    },
    {
      key: 'admin-fees',
      title: 'Fee Collection Report',
      description: 'Complete invoice billing ledger, paid amounts, and outstanding balances.',
      icon: CreditCard,
      filename: 'edumanage-fee-collection-report.pdf',
      run: () => reportPdfApi.adminFees(),
    },
    {
      key: 'admin-enrollment',
      title: 'Enrollment Report',
      description: 'Student intake breakdown grouped by department, course, semester, and section.',
      icon: GraduationCap,
      filename: 'edumanage-enrollment-report.pdf',
      run: () => reportPdfApi.adminEnrollment(),
    },
  ];

  const facultyPdfCards = [
    {
      key: 'fac-attendance',
      title: 'Class Attendance Report',
      description: 'Subject-wise student attendance rates across your assigned classes.',
      icon: CalendarCheck,
      filename: 'edumanage-class-attendance.pdf',
      run: () => reportPdfApi.facultyAttendance(selectedSubjectId ? { subjectId: selectedSubjectId } : {}),
    },
    {
      key: 'fac-performance',
      title: 'Subject-Wise Student Performance',
      description: 'Examination scores, percentages, grades, and pass rates for assigned subjects.',
      icon: Award,
      filename: 'edumanage-subject-performance.pdf',
      run: () => reportPdfApi.facultyPerformance(selectedSubjectId ? { subjectId: selectedSubjectId } : {}),
    },
    {
      key: 'fac-assignments',
      title: 'Assignment Grading Report',
      description: 'Coursework submission status, awarded marks, and feedback summary.',
      icon: FolderKanban,
      filename: 'edumanage-assignment-grading.pdf',
      run: () => reportPdfApi.facultyAssignments(selectedAssignmentId ? { assignmentId: selectedAssignmentId } : {}),
    },
  ];

  const studentPdfCards = [
    {
      key: 'stu-academic',
      title: 'Personal Academic Report',
      description: 'Cumulative GPA, attendance percentage summary, and published academic performance.',
      icon: GraduationCap,
      filename: 'my-academic-report.pdf',
      run: () => reportPdfApi.studentAcademic(),
    },
    {
      key: 'stu-attendance',
      title: 'Personal Attendance Report',
      description: 'Subject-wise present, late, absent sessions and attendance compliance percentage.',
      icon: CalendarCheck,
      filename: 'my-attendance-report.pdf',
      run: () => reportPdfApi.studentAttendance(),
    },
    {
      key: 'stu-marksheet',
      title: 'Examination Marksheet',
      description: 'Official published examination marksheet with subject credits, grades, and GPA.',
      icon: Award,
      filename: 'my-examination-marksheet.pdf',
      run: () => reportPdfApi.studentMarksheet(),
    },
    {
      key: 'stu-fees',
      title: 'Personal Fee Statement',
      description: 'Complete invoice ledger with total billed, paid amounts, and remaining balance.',
      icon: CreditCard,
      filename: 'my-fee-statement.pdf',
      run: () => reportPdfApi.studentFees(),
    },
  ];

  const activePdfCards = isAdmin ? adminPdfCards : isFaculty ? facultyPdfCards : studentPdfCards;

  if (loading) return <LoadingSpinner label="Generating institutional analytics..." />;
  if (!isStudent && (error || !data)) {
    return (
      <ErrorState
        title="Reports unavailable"
        message={error}
        onRetry={loadReports}
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={isStudent ? 'My Official PDF Reports' : 'Reports & PDF Export Center'}
        description={
          isStudent
            ? 'Download your official EduManage PDF academic transcript, attendance report, marksheet, and fee statement.'
            : 'Generate branded PDF reports from live MongoDB records alongside institutional analytics.'
        }
        actions={
          !isStudent && data?.departmentStats ? (
            <Button
              variant="outline"
              onClick={() => exportToCsv('department-analytics', data.departmentStats)}
            >
              <Download className="h-4 w-4" />
              Export Department CSV
            </Button>
          ) : null
        }
      />

      {/* Branded PDFKit Download Center */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <CardTitle>Printable PDF Reports (PDFKit)</CardTitle>
              <CardDescription>
                {isAdmin
                  ? 'Institutional reports generated directly from live MongoDB collections'
                  : isFaculty
                  ? 'Reports strictly scoped to your assigned subjects, classes, and coursework'
                  : 'Secure self-only personal academic and financial statements'}
              </CardDescription>
            </div>
          </div>

          {isAdmin && (
            <select
              className="flex h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm"
              value={adminDeptFilter}
              onChange={(e) => setAdminDeptFilter(e.target.value)}
            >
              <option value="">All Departments (Scope)</option>
              {departments.map((d) => (
                <option key={d._id} value={d._id}>{d.code} — {d.name}</option>
              ))}
            </select>
          )}

          {isFaculty && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                className="flex h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm"
                value={selectedSubjectId}
                onChange={(e) => setSelectedSubjectId(e.target.value)}
              >
                <option value="">All Assigned Subjects</option>
                {facultySubjects.map((s) => (
                  <option key={s._id} value={s._id}>{s.code} — {s.name}</option>
                ))}
              </select>
              <select
                className="flex h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm"
                value={selectedAssignmentId}
                onChange={(e) => setSelectedAssignmentId(e.target.value)}
              >
                <option value="">All My Assignments</option>
                {facultyAssignments.map((a) => (
                  <option key={a._id} value={a._id}>{a.title}</option>
                ))}
              </select>
            </div>
          )}
        </CardHeader>

        <CardContent>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {activePdfCards.map((card) => {
              const Icon = card.icon;
              const isBusy = downloadingKey === card.key;
              return (
                <div
                  key={card.key}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/60 p-4 transition-all hover:border-indigo-200 hover:bg-white"
                >
                  <div>
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white border border-slate-200 text-indigo-700">
                      <Icon className="h-4 w-4" />
                    </div>
                    <h3 className="mt-3 text-sm font-semibold text-slate-900">{card.title}</h3>
                    <p className="mt-1 text-xs text-slate-500 leading-relaxed">{card.description}</p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-4 w-full"
                    disabled={isBusy}
                    onClick={() => handleDownloadPdf(card.key, card.filename, card.run)}
                  >
                    <Download className="h-3.5 w-3.5" />
                    {isBusy ? 'Generating PDF...' : 'Download PDF'}
                  </Button>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Staff Institutional Charts & Summaries */}
      {!isStudent && data && (
        <>
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>Department Capacity Comparison</CardTitle>
                  <CardDescription>Students, faculty, and courses per department</CardDescription>
                </div>
                <BarChart3 className="h-5 w-5 text-indigo-600" />
              </CardHeader>
              <CardContent className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.departmentStats}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="code" tick={{ fill: '#64748b', fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fill: '#64748b', fontSize: 12 }} />
                    <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#e2e8f0', fontSize: 12 }} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="studentCount" name="Students" fill="#3730a3" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="facultyCount" name="Faculty" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="courseCount" name="Courses" fill="#10b981" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>Subject Academic Performance</CardTitle>
                  <CardDescription>Average score % and pass rate by subject</CardDescription>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => exportToCsv('subject-performance', data.examPerformance)}
                >
                  <Download className="h-4 w-4" />
                  CSV
                </Button>
              </CardHeader>
              <CardContent className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.examPerformance}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="code" tick={{ fill: '#64748b', fontSize: 12 }} />
                    <YAxis domain={[0, 100]} unit="%" tick={{ fill: '#64748b', fontSize: 12 }} />
                    <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#e2e8f0', fontSize: 12 }} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="avgPercentage" name="Avg Score %" fill="#4338ca" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="passRate" name="Pass Rate %" fill="#10b981" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="overflow-hidden">
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-rose-600" />
                    Low Attendance Alerts (&lt; 75%)
                  </CardTitle>
                  <CardDescription>Students requiring academic attendance intervention</CardDescription>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => exportToCsv('low-attendance-alerts', data.lowAttendanceStudents)}
                >
                  <Download className="h-4 w-4" />
                  CSV
                </Button>
              </CardHeader>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Student</TableHead>
                    <TableHead>ID</TableHead>
                    <TableHead>Classes</TableHead>
                    <TableHead>Rate</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.lowAttendanceStudents.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center text-sm text-slate-500 py-8">
                        All students meet the 75% attendance threshold.
                      </TableCell>
                    </TableRow>
                  ) : (
                    data.lowAttendanceStudents.map((s) => (
                      <TableRow key={s.studentId}>
                        <TableCell>
                          <p className="font-medium text-slate-900">{s.name}</p>
                          <p className="text-xs text-slate-500">Sem {s.semester}</p>
                        </TableCell>
                        <TableCell className="font-mono text-xs">{s.studentId}</TableCell>
                        <TableCell className="text-sm">{s.attended}/{s.total}</TableCell>
                        <TableCell><Badge status="ABSENT">{s.percentage}%</Badge></TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </Card>

            <Card className="overflow-hidden">
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>Fee Collection Summary by Category</CardTitle>
                  <CardDescription>Revenue breakdown across fee types</CardDescription>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => exportToCsv('fee-summary', data.feeSummaryByType)}
                >
                  <Download className="h-4 w-4" />
                  CSV
                </Button>
              </CardHeader>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Category</TableHead>
                    <TableHead>Invoices</TableHead>
                    <TableHead>Total Billed</TableHead>
                    <TableHead>Collected</TableHead>
                    <TableHead>Pending</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.feeSummaryByType.map((f) => (
                    <TableRow key={f.feeType}>
                      <TableCell className="font-semibold text-slate-900">{f.feeType}</TableCell>
                      <TableCell>{f.invoices}</TableCell>
                      <TableCell>{formatCurrency(f.totalAmount)}</TableCell>
                      <TableCell className="text-emerald-700 font-medium">{formatCurrency(f.paidAmount)}</TableCell>
                      <TableCell className="text-amber-700 font-medium">{formatCurrency(f.pendingAmount)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
