import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Plus,
  ClipboardList,
  Award,
  CheckCircle2,
  Trash2,
  Pencil,
  BarChart3,
  FileText,
  Sliders,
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
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import {
  examinationApi,
  marksApi,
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
import { formatDate } from '@/utils/formatters';

const SECTIONS = ['A', 'B', 'C', 'D'];
const SEMESTERS = [1, 2, 3, 4, 5, 6, 7, 8];

const DEFAULT_TIERS = [
  { grade: 'A+', minPercentage: 90, maxPercentage: 100, gradePoint: 10, remarks: 'Outstanding' },
  { grade: 'A', minPercentage: 80, maxPercentage: 89.99, gradePoint: 9, remarks: 'Excellent' },
  { grade: 'B+', minPercentage: 70, maxPercentage: 79.99, gradePoint: 8, remarks: 'Very Good' },
  { grade: 'B', minPercentage: 60, maxPercentage: 69.99, gradePoint: 7, remarks: 'Good' },
  { grade: 'C', minPercentage: 50, maxPercentage: 59.99, gradePoint: 6, remarks: 'Average' },
  { grade: 'D', minPercentage: 40, maxPercentage: 49.99, gradePoint: 5, remarks: 'Pass' },
  { grade: 'F', minPercentage: 0, maxPercentage: 39.99, gradePoint: 0, remarks: 'Fail' },
];

const examSchema = z.object({
  title: z.string().min(2, 'Exam title is required'),
  examType: z.enum(['MIDTERM', 'FINAL', 'QUIZ', 'PRACTICAL', 'ASSIGNMENT']),
  subject: z.string().min(1, 'Subject is required'),
  section: z.string().default('A'),
  date: z.string().min(1, 'Date is required'),
  maxMarks: z.coerce.number().min(1),
  passingMarks: z.coerce.number().min(0),
  academicYear: z.string().default('2026-2027'),
  status: z.enum(['SCHEDULED', 'ONGOING', 'COMPLETED', 'PUBLISHED']),
});

const previewGrade = (marksObtained, maxMarks, passingMarks, status, tiers) => {
  if (status === 'ABSENT') return { pct: 0, grade: 'AB', result: 'ABSENT' };
  const score = Number(marksObtained) || 0;
  const pct = maxMarks > 0 ? Number(((score / maxMarks) * 100).toFixed(1)) : 0;
  const passed = score >= passingMarks;
  const activeTiers = (tiers && tiers.length > 0 ? tiers : DEFAULT_TIERS)
    .slice()
    .sort((a, b) => b.minPercentage - a.minPercentage);
  let grade = 'F';
  if (passed) {
    const matched = activeTiers.find((t) => pct >= Number(t.minPercentage) && pct <= Number(t.maxPercentage));
    grade = matched ? matched.grade : 'F';
  }
  return { pct, grade, result: passed ? 'PASS' : 'FAIL' };
};

const triggerPdfDownload = (blobData, filename) => {
  const url = URL.createObjectURL(new Blob([blobData], { type: 'application/pdf' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

export function ExaminationsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const isStudent = user?.role === 'STUDENT';
  const isAdmin = user?.role === 'ADMIN';
  const isFaculty = user?.role === 'FACULTY';

  const [departments, setDepartments] = useState([]);
  const [courses, setCourses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [gradingTiers, setGradingTiers] = useState(DEFAULT_TIERS);
  const [savingRules, setSavingRules] = useState(false);

  // Exam schedule filters
  const [examFilters, setExamFilters] = useState({
    department: '',
    course: '',
    semester: '',
    section: '',
    subject: '',
    date: '',
  });

  const [exams, setExams] = useState([]);
  const [marksList, setMarksList] = useState([]);
  const [marksMeta, setMarksMeta] = useState(null);
  const [marksPage, setMarksPage] = useState(1);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);

  const [examModal, setExamModal] = useState(false);
  const [editingExam, setEditingExam] = useState(null);
  const [savingExam, setSavingExam] = useState(false);

  // Bulk Marks Entry
  const [selectedExamId, setSelectedExamId] = useState('');
  const [markEntries, setMarkEntries] = useState([]);
  const [savingMarks, setSavingMarks] = useState(false);

  // Individual Academic Performance Report state
  const [studentReport, setStudentReport] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const { register, handleSubmit, reset, formState: { errors } } = useForm({
    resolver: zodResolver(examSchema),
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const exQuery = { all: 'true', mine: isFaculty ? 'true' : undefined };
      if (examFilters.department) exQuery.department = examFilters.department;
      if (examFilters.course) exQuery.course = examFilters.course;
      if (examFilters.semester) exQuery.semester = examFilters.semester;
      if (examFilters.section) exQuery.section = examFilters.section;
      if (examFilters.subject) exQuery.subject = examFilters.subject;
      if (examFilters.date) exQuery.date = examFilters.date;

      const [exRes, mkRes, analyticsRes, rulesRes] = await Promise.all([
        examinationApi.list(exQuery),
        marksApi.list({ page: marksPage, limit: 12 }),
        marksApi.analytics(),
        examinationApi.getGradingRules().catch(() => ({ data: { tiers: DEFAULT_TIERS } })),
      ]);

      const exData = exRes.data || [];
      setExams(exData);
      if (exData.length > 0 && !exData.some((e) => e._id === selectedExamId)) {
        setSelectedExamId(exData[0]._id);
      } else if (exData.length === 0) {
        setSelectedExamId('');
      }
      setMarksList(mkRes.data || []);
      setMarksMeta(mkRes.meta);
      setAnalytics(analyticsRes.data);
      if (rulesRes?.data?.tiers?.length) {
        setGradingTiers(rulesRes.data.tiers);
      }
    } catch (err) {
      toast.error('Failed to load examinations', err.message);
    } finally {
      setLoading(false);
    }
  }, [isFaculty, marksPage, examFilters, selectedExamId, toast]);

  useEffect(() => {
    if (!isStudent) {
      Promise.all([
        departmentApi.list({ all: 'true' }),
        courseApi.list({ all: 'true' }),
        subjectApi.list({ all: 'true', mine: isFaculty ? 'true' : undefined }),
      ])
        .then(([deptRes, courseRes, subRes]) => {
          setDepartments(deptRes.data || []);
          setCourses(courseRes.data || []);
          setSubjects(subRes.data || []);
        })
        .catch(() => {});
    } else {
      marksApi.studentReport('me').then((res) => setStudentReport(res.data)).catch(() => {});
    }
  }, [isStudent, isFaculty]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (isStudent || !selectedExamId) {
      setMarkEntries([]);
      return;
    }
    const exam = exams.find((e) => e._id === selectedExamId);
    if (!exam) return;

    const loadGradebook = async () => {
      try {
        const stuParams = {
          course: exam.course?._id || exam.course,
          semester: exam.semester,
          all: 'true',
        };
        if (exam.section) stuParams.section = exam.section;

        const [stuRes, mkRes] = await Promise.all([
          studentApi.list(stuParams),
          marksApi.list({ examination: exam._id, all: 'true' }),
        ]);
        const mkMap = new Map(
          (mkRes.data || []).map((m) => [String(m.student?._id || m.student), m])
        );
        const rows = (stuRes.data || []).map((stu) => {
          const prev = mkMap.get(String(stu._id));
          return {
            student: stu._id,
            studentId: stu.studentId,
            name: stu.user?.name,
            marksObtained: prev ? prev.marksObtained : 0,
            status: prev ? prev.status : 'PASS',
            remarks: prev ? prev.remarks : '',
          };
        });
        setMarkEntries(rows);
      } catch {
        // silent
      }
    };
    loadGradebook();
  }, [selectedExamId, exams, isStudent]);

  const activeExam = useMemo(() => exams.find((e) => e._id === selectedExamId), [exams, selectedExamId]);

  const openNewExam = () => {
    setEditingExam(null);
    reset({
      title: '',
      examType: 'MIDTERM',
      subject: subjects[0]?._id || '',
      section: 'A',
      date: new Date().toISOString().split('T')[0],
      maxMarks: 100,
      passingMarks: 40,
      academicYear: '2026-2027',
      status: 'SCHEDULED',
    });
    setExamModal(true);
  };

  const openEditExam = (ex) => {
    setEditingExam(ex);
    reset({
      title: ex.title,
      examType: ex.examType,
      subject: ex.subject?._id || '',
      section: ex.section || 'A',
      date: ex.date ? new Date(ex.date).toISOString().split('T')[0] : '',
      maxMarks: ex.maxMarks,
      passingMarks: ex.passingMarks,
      academicYear: ex.academicYear || '2026-2027',
      status: ex.status,
    });
    setExamModal(true);
  };

  const onSaveExam = async (values) => {
    if (Number(values.passingMarks) > Number(values.maxMarks)) {
      toast.error('Invalid marks configuration', 'Passing marks cannot exceed maximum marks.');
      return;
    }
    const sub = subjects.find((s) => s._id === values.subject);
    if (!sub) return;
    setSavingExam(true);
    try {
      const payload = {
        ...values,
        course: sub.course?._id || sub.course,
        department: sub.department?._id || sub.department,
        semester: sub.semester,
      };
      if (editingExam) {
        await examinationApi.update(editingExam._id, payload);
        toast.success('Examination updated');
      } else {
        await examinationApi.create(payload);
        toast.success('Examination scheduled');
      }
      setExamModal(false);
      loadAll();
    } catch (err) {
      toast.error('Failed to save examination', err.message);
    } finally {
      setSavingExam(false);
    }
  };

  const publishExam = async (exam) => {
    try {
      await examinationApi.update(exam._id, { status: 'PUBLISHED' });
      toast.success('Results published', 'Students can now view published scores and transcripts.');
      loadAll();
    } catch (err) {
      toast.error('Failed to publish', err.message);
    }
  };

  const deleteExam = async (id) => {
    try {
      await examinationApi.remove(id);
      toast.success('Examination deleted');
      loadAll();
    } catch (err) {
      toast.error('Delete failed', err.message);
    }
  };

  const saveBulkMarks = async () => {
    if (!selectedExamId || markEntries.length === 0 || !activeExam) return;
    const overLimit = markEntries.find(
      (e) => e.status !== 'ABSENT' && (Number(e.marksObtained) < 0 || Number(e.marksObtained) > activeExam.maxMarks)
    );
    if (overLimit) {
      toast.error(
        'Invalid marks entered',
        `Marks for ${overLimit.name} (${overLimit.studentId}) must be between 0 and ${activeExam.maxMarks}.`
      );
      return;
    }
    setSavingMarks(true);
    try {
      await marksApi.enterBulk({
        examination: selectedExamId,
        entries: markEntries.map((e) => ({
          student: e.student,
          marksObtained: Number(e.marksObtained),
          status: e.status === 'ABSENT' ? 'ABSENT' : undefined,
          remarks: e.remarks,
        })),
      });
      toast.success('Marks saved', 'Grades calculated using active grading rules.');
      loadAll();
    } catch (err) {
      toast.error('Failed to save marks', err.message);
    } finally {
      setSavingMarks(false);
    }
  };

  const openStudentPerformanceReport = async (studentId) => {
    setReportModalOpen(true);
    setReportLoading(true);
    try {
      const res = await marksApi.studentReport(studentId);
      setStudentReport(res.data);
    } catch (err) {
      toast.error('Failed to load report', err.message);
      setReportModalOpen(false);
    } finally {
      setReportLoading(false);
    }
  };

  const handleDownloadTranscriptPdf = async (studentId, label = 'transcript') => {
    setDownloadingPdf(true);
    try {
      const blob = await marksApi.downloadStudentReportPdf(studentId);
      triggerPdfDownload(blob, `edumanage-academic-report-${label}.pdf`);
      toast.success('Academic report PDF downloaded');
    } catch (err) {
      toast.error('PDF download failed', err.message);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const updateTierField = (index, field, value) => {
    setGradingTiers((prev) =>
      prev.map((tier, idx) => (idx === index ? { ...tier, [field]: value } : tier))
    );
  };

  const handleSaveGradingRules = async () => {
    setSavingRules(true);
    try {
      const payload = {
        tiers: gradingTiers.map((t) => ({
          grade: String(t.grade).trim(),
          minPercentage: Number(t.minPercentage),
          maxPercentage: Number(t.maxPercentage),
          gradePoint: Number(t.gradePoint),
          remarks: t.remarks || '',
        })),
      };
      const res = await examinationApi.updateGradingRules(payload);
      setGradingTiers(res.data?.tiers || payload.tiers);
      toast.success('Grading rules updated', 'New scale will apply to marks entry and transcripts.');
    } catch (err) {
      toast.error('Failed to update grading rules', err.message);
    } finally {
      setSavingRules(false);
    }
  };

  if (isStudent) {
    const perf = analytics?.summary || { averagePercentage: 0, totalEntries: 0, passRate: 0, highestPercentage: 0 };
    const upcoming = exams.filter((e) => ['SCHEDULED', 'ONGOING'].includes(e.status));

    return (
      <div className="space-y-6">
        <PageHeader
          title="Examination Marks & Results"
          description="View published examination grades, performance analytics, upcoming schedule, and academic report."
          actions={
            <Button
              size="sm"
              disabled={downloadingPdf}
              onClick={() => handleDownloadTranscriptPdf('me', user?.name?.replace(/\s+/g, '-').toLowerCase() || 'student')}
            >
              <FileText className="h-4 w-4" />
              {downloadingPdf ? 'Generating...' : 'Download Academic Report PDF'}
            </Button>
          }
        />

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard title="Average Score" value={`${perf.averagePercentage}%`} subtitle="Across published exams" icon={Award} accent="indigo" />
          <StatCard title="Highest Score" value={`${perf.highestPercentage}%`} subtitle="Personal best" icon={BarChart3} accent="emerald" />
          <StatCard title="Published Results" value={perf.totalEntries} subtitle={`${perf.passRate}% pass rate`} icon={CheckCircle2} accent="sky" />
          <StatCard title="Cumulative GPA" value={studentReport?.summary?.gpa ?? '0.00'} subtitle="Out of 10.00 scale" icon={ClipboardList} accent="amber" />
        </div>

        {analytics?.bySubject?.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Subject Performance Overview</CardTitle>
              <CardDescription>Average percentage across published subject evaluations</CardDescription>
            </CardHeader>
            <CardContent className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.bySubject}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="code" tick={{ fill: '#64748b', fontSize: 12 }} />
                  <YAxis domain={[0, 100]} unit="%" tick={{ fill: '#64748b', fontSize: 12 }} />
                  <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#e2e8f0', fontSize: 12 }} />
                  <Bar dataKey="avgPercentage" name="Score %" fill="#4338ca" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        )}

        <Tabs defaultValue="results">
          <TabsList>
            <TabsTrigger value="results">Published Results</TabsTrigger>
            <TabsTrigger value="report">Academic Report</TabsTrigger>
            <TabsTrigger value="upcoming">Upcoming Schedule ({upcoming.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="results">
            <Card className="overflow-hidden">
              {loading ? (
                <LoadingSpinner />
              ) : marksList.length === 0 ? (
                <div className="p-6"><EmptyState icon={Award} title="No published results available yet" /></div>
              ) : (
                <>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Examination</TableHead>
                        <TableHead>Subject</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead>Score</TableHead>
                        <TableHead>Percentage</TableHead>
                        <TableHead>Grade</TableHead>
                        <TableHead>Result</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {marksList.map((m) => (
                        <TableRow key={m._id}>
                          <TableCell>
                            <p className="font-semibold text-slate-900">{m.examination?.title}</p>
                            <p className="text-xs text-slate-500">{m.examination?.examType}</p>
                          </TableCell>
                          <TableCell>{m.subject?.code} — {m.subject?.name}</TableCell>
                          <TableCell className="text-sm text-slate-600">{formatDate(m.examination?.date)}</TableCell>
                          <TableCell className="font-semibold">{m.marksObtained} / {m.maxMarks}</TableCell>
                          <TableCell>{m.percentage}%</TableCell>
                          <TableCell><span className="font-bold text-indigo-700">{m.grade}</span></TableCell>
                          <TableCell><Badge status={m.status}>{m.status}</Badge></TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                  <Pagination meta={marksMeta} onPageChange={setMarksPage} />
                </>
              )}
            </Card>
          </TabsContent>

          <TabsContent value="report">
            <Card className="p-5 space-y-4">
              {!studentReport ? (
                <EmptyState icon={FileText} title="No published transcript records yet" />
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                    <div>
                      <h3 className="text-base font-semibold text-slate-900">{studentReport.student.name}</h3>
                      <p className="text-xs text-slate-500">
                        {studentReport.student.studentId} • {studentReport.student.department} • {studentReport.student.course} (Sem {studentReport.student.semester} Sec {studentReport.student.section})
                      </p>
                    </div>
                    <Button
                      size="sm"
                      disabled={downloadingPdf}
                      onClick={() => handleDownloadTranscriptPdf('me', studentReport.student.studentId)}
                    >
                      <FileText className="h-4 w-4" />
                      Download PDF Transcript
                    </Button>
                  </div>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Subject</TableHead>
                        <TableHead>Examination</TableHead>
                        <TableHead>Score</TableHead>
                        <TableHead>%</TableHead>
                        <TableHead>Grade</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {studentReport.marks.map((row) => (
                        <TableRow key={row._id}>
                          <TableCell className="text-sm font-medium">{row.subjectCode} — {row.subjectName}</TableCell>
                          <TableCell className="text-sm text-slate-600">{row.examTitle}</TableCell>
                          <TableCell className="font-semibold">{row.marksObtained} / {row.maxMarks}</TableCell>
                          <TableCell>{row.percentage}%</TableCell>
                          <TableCell className="font-bold text-indigo-700">{row.grade}</TableCell>
                          <TableCell><Badge status={row.status}>{row.status}</Badge></TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </>
              )}
            </Card>
          </TabsContent>

          <TabsContent value="upcoming">
            <Card className="overflow-hidden">
              {upcoming.length === 0 ? (
                <div className="p-6"><EmptyState icon={ClipboardList} title="No upcoming exams scheduled" /></div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Examination</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Subject</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Max / Passing Marks</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {upcoming.map((ex) => (
                      <TableRow key={ex._id}>
                        <TableCell className="font-semibold text-slate-900">{ex.title}</TableCell>
                        <TableCell><Badge variant="secondary">{ex.examType}</Badge></TableCell>
                        <TableCell>{ex.subject?.code} — {ex.subject?.name}</TableCell>
                        <TableCell>{formatDate(ex.date)}</TableCell>
                        <TableCell>{ex.maxMarks} / {ex.passingMarks}</TableCell>
                        <TableCell><Badge status={ex.status}>{ex.status}</Badge></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Examinations & Marks"
        description="Schedule assessments, enter marks with configurable grading rules, publish results, and export academic performance reports."
        actions={
          isAdmin ? (
            <Button onClick={openNewExam}>
              <Plus className="h-4 w-4" />
              Schedule Examination
            </Button>
          ) : null
        }
      />

      <Tabs defaultValue="exams">
        <TabsList>
          <TabsTrigger value="exams">Examinations</TabsTrigger>
          <TabsTrigger value="gradebook">Enter Marks (Gradebook)</TabsTrigger>
          <TabsTrigger value="ledger">Graded Results & Reports</TabsTrigger>
          <TabsTrigger value="analytics">Performance Analytics</TabsTrigger>
          {isAdmin && <TabsTrigger value="rules">Grading Rules</TabsTrigger>}
        </TabsList>

        <TabsContent value="exams" className="space-y-4">
          <Card className="p-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-7">
              <select
                className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                value={examFilters.department}
                onChange={(e) => setExamFilters((f) => ({ ...f, department: e.target.value, course: '' }))}
              >
                <option value="">All Departments</option>
                {departments.map((d) => (
                  <option key={d._id} value={d._id}>{d.code}</option>
                ))}
              </select>
              <select
                className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                value={examFilters.course}
                onChange={(e) => setExamFilters((f) => ({ ...f, course: e.target.value }))}
              >
                <option value="">All Courses</option>
                {courses
                  .filter((c) => !examFilters.department || String(c.department?._id || c.department) === examFilters.department)
                  .map((c) => (
                    <option key={c._id} value={c._id}>{c.code}</option>
                  ))}
              </select>
              <select
                className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                value={examFilters.semester}
                onChange={(e) => setExamFilters((f) => ({ ...f, semester: e.target.value }))}
              >
                <option value="">All Semesters</option>
                {SEMESTERS.map((s) => (
                  <option key={s} value={s}>Sem {s}</option>
                ))}
              </select>
              <select
                className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                value={examFilters.section}
                onChange={(e) => setExamFilters((f) => ({ ...f, section: e.target.value }))}
              >
                <option value="">All Sections</option>
                {SECTIONS.map((sec) => (
                  <option key={sec} value={sec}>Sec {sec}</option>
                ))}
              </select>
              <select
                className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                value={examFilters.subject}
                onChange={(e) => setExamFilters((f) => ({ ...f, subject: e.target.value }))}
              >
                <option value="">All Subjects</option>
                {subjects.map((s) => (
                  <option key={s._id} value={s._id}>{s.code}</option>
                ))}
              </select>
              <Input
                type="date"
                value={examFilters.date}
                onChange={(e) => setExamFilters((f) => ({ ...f, date: e.target.value }))}
                title="Exam Date"
              />
              <Button
                variant="outline"
                onClick={() => setExamFilters({ department: '', course: '', semester: '', section: '', subject: '', date: '' })}
              >
                Reset
              </Button>
            </div>
          </Card>

          <Card className="overflow-hidden">
            {loading ? (
              <LoadingSpinner />
            ) : exams.length === 0 ? (
              <div className="p-6"><EmptyState icon={ClipboardList} title="No examinations match the selected filters" /></div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Title</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Subject & Cohort</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Marks (Max / Pass)</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {exams.map((ex) => (
                    <TableRow key={ex._id}>
                      <TableCell className="font-semibold text-slate-900">{ex.title}</TableCell>
                      <TableCell><Badge variant="secondary">{ex.examType}</Badge></TableCell>
                      <TableCell>
                        <p className="text-sm text-slate-800">{ex.subject?.code} — {ex.subject?.name}</p>
                        <p className="text-xs text-slate-500">{ex.course?.code} • Sem {ex.semester} • Sec {ex.section || 'A'}</p>
                      </TableCell>
                      <TableCell className="text-sm text-slate-600">{formatDate(ex.date)}</TableCell>
                      <TableCell className="text-sm">{ex.maxMarks} / {ex.passingMarks}</TableCell>
                      <TableCell><Badge status={ex.status}>{ex.status}</Badge></TableCell>
                      <TableCell className="text-right space-x-1">
                        {ex.status !== 'PUBLISHED' && (
                          <Button variant="outline" size="sm" onClick={() => publishExam(ex)}>
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                            Publish
                          </Button>
                        )}
                        <Button variant="ghost" size="icon" onClick={() => openEditExam(ex)} title="Edit Exam">
                          <Pencil className="h-4 w-4 text-indigo-600" />
                        </Button>
                        {isAdmin && (
                          <Button variant="ghost" size="icon" onClick={() => deleteExam(ex._id)} title="Delete Exam">
                            <Trash2 className="h-4 w-4 text-rose-600" />
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="gradebook" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <CardTitle>Bulk Marks Entry & Live Grade Preview</CardTitle>
                <CardDescription>
                  {activeExam
                    ? `${activeExam.subject?.name} • Sem ${activeExam.semester} Sec ${activeExam.section || 'A'} • Max Marks: ${activeExam.maxMarks} • Passing: ${activeExam.passingMarks}`
                    : 'Select an examination to enter student scores'}
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  className="flex h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm"
                  value={selectedExamId}
                  onChange={(e) => setSelectedExamId(e.target.value)}
                >
                  {exams.map((ex) => (
                    <option key={ex._id} value={ex._id}>
                      {ex.title} ({ex.subject?.code} • Sec {ex.section || 'A'})
                    </option>
                  ))}
                </select>
                <Button onClick={saveBulkMarks} disabled={savingMarks || markEntries.length === 0}>
                  {savingMarks ? 'Saving...' : 'Save All Marks'}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {markEntries.length === 0 ? (
                <div className="p-6"><EmptyState icon={ClipboardList} title="No students found for this exam's course & section" /></div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Student ID</TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead>Marks (Max {activeExam?.maxMarks})</TableHead>
                      <TableHead>Live Grade</TableHead>
                      <TableHead>Absent?</TableHead>
                      <TableHead>Remarks</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {markEntries.map((row, idx) => {
                      const numMarks = Number(row.marksObtained);
                      const invalidMarks =
                        row.status !== 'ABSENT' &&
                        (Number.isNaN(numMarks) || numMarks < 0 || numMarks > (activeExam?.maxMarks || 100));
                      const calc = previewGrade(
                        row.marksObtained,
                        activeExam?.maxMarks || 100,
                        activeExam?.passingMarks || 40,
                        row.status,
                        gradingTiers
                      );
                      return (
                        <TableRow key={row.student}>
                          <TableCell className="font-mono text-xs font-semibold text-indigo-700">{row.studentId}</TableCell>
                          <TableCell className="font-medium text-slate-900">{row.name}</TableCell>
                          <TableCell>
                            <Input
                              type="number"
                              min={0}
                              max={activeExam?.maxMarks || 100}
                              disabled={row.status === 'ABSENT'}
                              value={row.marksObtained}
                              onChange={(e) => {
                                const val = e.target.value;
                                setMarkEntries((prev) =>
                                  prev.map((item, i) => (i === idx ? { ...item, marksObtained: val } : item))
                                );
                              }}
                              className={`w-24 h-8 ${invalidMarks ? 'border-rose-500 text-rose-600' : ''}`}
                            />
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-indigo-700 text-xs">{calc.grade}</span>
                              <Badge status={calc.result}>{calc.pct}% • {calc.result}</Badge>
                            </div>
                          </TableCell>
                          <TableCell>
                            <input
                              type="checkbox"
                              checked={row.status === 'ABSENT'}
                              onChange={(e) => {
                                const isAbs = e.target.checked;
                                setMarkEntries((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, status: isAbs ? 'ABSENT' : 'PASS' } : item
                                  )
                                );
                              }}
                              className="h-4 w-4 accent-indigo-600"
                            />
                          </TableCell>
                          <TableCell>
                            <Input
                              placeholder="Optional remarks..."
                              value={row.remarks}
                              onChange={(e) => {
                                const val = e.target.value;
                                setMarkEntries((prev) =>
                                  prev.map((item, i) => (i === idx ? { ...item, remarks: val } : item))
                                );
                              }}
                              className="h-8 text-xs"
                            />
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="ledger">
          <Card className="overflow-hidden">
            {marksList.length === 0 ? (
              <div className="p-6"><EmptyState icon={Award} title="No graded marks recorded yet" /></div>
            ) : (
              <>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Student</TableHead>
                      <TableHead>Examination</TableHead>
                      <TableHead>Subject</TableHead>
                      <TableHead>Score</TableHead>
                      <TableHead>Grade</TableHead>
                      <TableHead>Result</TableHead>
                      <TableHead className="text-right">Academic Report</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {marksList.map((m) => (
                      <TableRow key={m._id}>
                        <TableCell>
                          <p className="font-medium text-slate-900">{m.student?.user?.name}</p>
                          <p className="text-xs text-slate-500">{m.student?.studentId}</p>
                        </TableCell>
                        <TableCell className="text-sm">{m.examination?.title}</TableCell>
                        <TableCell className="text-sm">{m.subject?.code}</TableCell>
                        <TableCell className="font-semibold">
                          {m.marksObtained}/{m.maxMarks} ({m.percentage}%)
                        </TableCell>
                        <TableCell className="font-bold text-indigo-700">{m.grade}</TableCell>
                        <TableCell><Badge status={m.status}>{m.status}</Badge></TableCell>
                        <TableCell className="text-right">
                          {m.student?._id && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => openStudentPerformanceReport(m.student._id)}
                            >
                              <FileText className="h-3.5 w-3.5 text-indigo-600" />
                              Report
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <Pagination meta={marksMeta} onPageChange={setMarksPage} />
              </>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="analytics" className="space-y-6">
          {analytics && (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard title="Total Graded Entries" value={analytics.summary.totalEntries} icon={ClipboardList} accent="indigo" />
                <StatCard title="Pass Rate" value={`${analytics.summary.passRate}%`} subtitle={`${analytics.summary.passCount} passed / ${analytics.summary.failCount} failed`} icon={CheckCircle2} accent="emerald" />
                <StatCard title="Average Score" value={`${analytics.summary.averagePercentage}%`} icon={Award} accent="sky" />
                <StatCard title="Top Score" value={`${analytics.summary.highestPercentage}%`} icon={BarChart3} accent="amber" />
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <Card>
                  <CardHeader>
                    <CardTitle>Subject Average & Pass Rate</CardTitle>
                    <CardDescription>Academic performance across evaluated subjects</CardDescription>
                  </CardHeader>
                  <CardContent className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analytics.bySubject}>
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

                <Card>
                  <CardHeader>
                    <CardTitle>Grade Distribution</CardTitle>
                    <CardDescription>Count of students per grade bracket</CardDescription>
                  </CardHeader>
                  <CardContent className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analytics.gradeDistribution}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                        <XAxis dataKey="grade" tick={{ fill: '#64748b', fontSize: 12 }} />
                        <YAxis allowDecimals={false} tick={{ fill: '#64748b', fontSize: 12 }} />
                        <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#e2e8f0', fontSize: 12 }} />
                        <Bar dataKey="count" name="Students" fill="#0f172a" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>
              </div>
            </>
          )}
        </TabsContent>

        {isAdmin && (
          <TabsContent value="rules" className="space-y-4">
            <Card>
              <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Sliders className="h-5 w-5 text-indigo-600" />
                  <div>
                    <CardTitle>Configurable Grading Rules</CardTitle>
                    <CardDescription>
                      Define percentage thresholds and grade points stored in MongoDB for automatic grade & GPA calculation.
                    </CardDescription>
                  </div>
                </div>
                <Button onClick={handleSaveGradingRules} disabled={savingRules}>
                  {savingRules ? 'Saving...' : 'Save Grading Rules'}
                </Button>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Grade Label</TableHead>
                      <TableHead>Min %</TableHead>
                      <TableHead>Max %</TableHead>
                      <TableHead>Grade Point (GPA)</TableHead>
                      <TableHead>Remarks</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {gradingTiers.map((tier, idx) => (
                      <TableRow key={idx}>
                        <TableCell>
                          <Input
                            value={tier.grade}
                            onChange={(e) => updateTierField(idx, 'grade', e.target.value)}
                            className="w-20 h-8 font-bold text-indigo-700"
                          />
                        </TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            step="0.01"
                            min={0}
                            max={100}
                            value={tier.minPercentage}
                            onChange={(e) => updateTierField(idx, 'minPercentage', e.target.value)}
                            className="w-24 h-8"
                          />
                        </TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            step="0.01"
                            min={0}
                            max={100}
                            value={tier.maxPercentage}
                            onChange={(e) => updateTierField(idx, 'maxPercentage', e.target.value)}
                            className="w-24 h-8"
                          />
                        </TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            step="0.5"
                            min={0}
                            max={10}
                            value={tier.gradePoint}
                            onChange={(e) => updateTierField(idx, 'gradePoint', e.target.value)}
                            className="w-24 h-8"
                          />
                        </TableCell>
                        <TableCell>
                          <Input
                            value={tier.remarks || ''}
                            onChange={(e) => updateTierField(idx, 'remarks', e.target.value)}
                            className="h-8 text-xs"
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>
        )}
      </Tabs>

      {/* Schedule / Edit Examination Modal */}
      <Dialog open={examModal} onOpenChange={setExamModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingExam ? 'Edit Examination' : 'Schedule Examination'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit(onSaveExam)} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Title</Label>
              <Input {...register('title')} placeholder="Midterm Assessment - Algorithms" />
              {errors.title && <p className="text-xs text-rose-600">{errors.title.message}</p>}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Exam Type</Label>
                <select className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm" {...register('examType')}>
                  <option value="MIDTERM">Midterm</option>
                  <option value="FINAL">Final</option>
                  <option value="QUIZ">Quiz</option>
                  <option value="PRACTICAL">Practical</option>
                  <option value="ASSIGNMENT">Assignment</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Subject</Label>
                <select className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm" {...register('subject')}>
                  {subjects.map((s) => (
                    <option key={s._id} value={s._id}>{s.code} — {s.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Section</Label>
                <select className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm" {...register('section')}>
                  {SECTIONS.map((sec) => (
                    <option key={sec} value={sec}>Section {sec}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Date</Label>
                <Input type="date" {...register('date')} />
              </div>
              <div className="space-y-1.5">
                <Label>Max Marks</Label>
                <Input type="number" {...register('maxMarks')} />
              </div>
              <div className="space-y-1.5">
                <Label>Passing Marks</Label>
                <Input type="number" {...register('passingMarks')} />
              </div>
              <div className="space-y-1.5">
                <Label>Status</Label>
                <select className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm" {...register('status')}>
                  <option value="SCHEDULED">Scheduled</option>
                  <option value="ONGOING">Ongoing</option>
                  <option value="COMPLETED">Completed</option>
                  <option value="PUBLISHED">Published</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Academic Year</Label>
                <Input {...register('academicYear')} />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setExamModal(false)}>Cancel</Button>
              <Button type="submit" disabled={savingExam}>{savingExam ? 'Saving...' : editingExam ? 'Save Changes' : 'Create Exam'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Individual Academic Performance Report Modal */}
      <Dialog open={reportModalOpen} onOpenChange={setReportModalOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Individual Academic Performance Report</DialogTitle>
          </DialogHeader>
          {reportLoading ? (
            <LoadingSpinner label="Compiling academic transcript..." />
          ) : studentReport ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 border border-slate-200 p-4">
                <div>
                  <h4 className="font-semibold text-slate-900">{studentReport.student.name}</h4>
                  <p className="text-xs text-slate-500">
                    {studentReport.student.studentId} • {studentReport.student.department} • {studentReport.student.course} (Sem {studentReport.student.semester} Sec {studentReport.student.section})
                  </p>
                </div>
                <div className="flex items-center gap-4 text-right">
                  <div>
                    <p className="text-xs text-slate-500">GPA</p>
                    <p className="text-lg font-bold text-indigo-700">{studentReport.summary.gpa}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Avg %</p>
                    <p className="text-lg font-bold text-slate-900">{studentReport.summary.averagePercentage}%</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Pass Rate</p>
                    <p className="text-lg font-bold text-emerald-700">{studentReport.summary.passRate}%</p>
                  </div>
                </div>
              </div>

              <div className="max-h-72 overflow-y-auto border rounded-lg">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Subject</TableHead>
                      <TableHead>Examination</TableHead>
                      <TableHead>Score</TableHead>
                      <TableHead>%</TableHead>
                      <TableHead>Grade</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {studentReport.marks.map((row) => (
                      <TableRow key={row._id}>
                        <TableCell className="text-xs font-medium">{row.subjectCode} — {row.subjectName}</TableCell>
                        <TableCell className="text-xs">{row.examTitle}</TableCell>
                        <TableCell className="text-xs font-semibold">{row.marksObtained}/{row.maxMarks}</TableCell>
                        <TableCell className="text-xs">{row.percentage}%</TableCell>
                        <TableCell className="text-xs font-bold text-indigo-700">{row.grade}</TableCell>
                        <TableCell><Badge status={row.status}>{row.status}</Badge></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <DialogFooter>
                <Button variant="outline" onClick={() => setReportModalOpen(false)}>Close</Button>
                <Button
                  disabled={downloadingPdf}
                  onClick={() => handleDownloadTranscriptPdf(studentReport.student._id, studentReport.student.studentId)}
                >
                  <FileText className="h-4 w-4" />
                  {downloadingPdf ? 'Generating...' : 'Download PDF Report'}
                </Button>
              </DialogFooter>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
