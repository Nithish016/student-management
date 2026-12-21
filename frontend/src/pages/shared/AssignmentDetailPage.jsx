import React, { useEffect, useState, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Paperclip,
  Download,
  Upload,
  Clock,
  CheckCircle2,
  Award,
  History,
  FileText,
  AlertTriangle,
  MessageSquare,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { assignmentApi } from '@/services/edumanageApi';
import { PageHeader } from '@/components/common/PageHeader';
import { StatCard } from '@/components/common/StatCard';
import { EmptyState } from '@/components/common/EmptyState';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';
import { ErrorState } from '@/components/common/ErrorState';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { formatDate } from '@/utils/formatters';

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
const ALLOWED_EXTENSIONS = ['.pdf', '.doc', '.docx', '.txt', '.csv', '.zip', '.jpg', '.jpeg', '.png', '.webp'];

const formatBytes = (bytes) => {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const saveBlobFile = (blob, filename) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

export function AssignmentDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { toast } = useToast();
  const isStudent = user?.role === 'STUDENT';
  const isStaff = user?.role === 'FACULTY' || user?.role === 'ADMIN';
  const portalBase = `/${user?.role?.toLowerCase() || 'student'}`;

  const [assignment, setAssignment] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Student submission state
  const [subFile, setSubFile] = useState(null);
  const [subContent, setSubContent] = useState('');
  const [subUrl, setSubUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Faculty grading modal state
  const [gradingSub, setGradingSub] = useState(null);
  const [gradeMarks, setGradeMarks] = useState('');
  const [gradeFeedback, setGradeFeedback] = useState('');
  const [savingGrade, setSavingGrade] = useState(false);

  // History viewer modal
  const [historySub, setHistorySub] = useState(null);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await assignmentApi.get(id);
      const doc = res.data;
      setAssignment(doc);
      if (isStudent && doc?.mySubmission) {
        setSubContent(doc.mySubmission.content || '');
        setSubUrl(
          doc.mySubmission.fileMetadata?.storageProvider === 'external'
            ? doc.mySubmission.submissionUrl || ''
            : ''
        );
      }
      if (isStaff) {
        const subRes = await assignmentApi.submissions(id);
        setSubmissions(subRes.data || []);
      }
    } catch (err) {
      setError(err.message || 'Unable to load assignment details');
      toast.error('Failed to load assignment', err.message);
    } finally {
      setLoading(false);
    }
  }, [id, isStudent, isStaff, toast]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleAttachmentDownload = async () => {
    try {
      const blob = await assignmentApi.downloadAttachment(assignment._id);
      const fallback = assignment.attachmentMetadata?.fileName || `${assignment.title}-attachment`;
      saveBlobFile(blob, fallback);
    } catch (err) {
      toast.error('Download failed', err.message);
    }
  };

  const handleSubmissionDownload = async (submission) => {
    try {
      const blob = await assignmentApi.downloadSubmission(submission._id);
      const fallback = submission.fileMetadata?.fileName || `submission-${submission._id}`;
      saveBlobFile(blob, fallback);
    } catch (err) {
      toast.error('Download failed', err.message);
    }
  };

  const handleStudentFilePick = (e) => {
    const file = e.target.files?.[0];
    if (!file) {
      setSubFile(null);
      return;
    }
    const lowerName = file.name.toLowerCase();
    const validExt = ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
    if (!validExt) {
      toast.error('Unsupported file type', `Allowed: ${ALLOWED_EXTENSIONS.join(', ')}`);
      e.target.value = '';
      return;
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      toast.error('File exceeds 10 MB limit');
      e.target.value = '';
      return;
    }
    setSubFile(file);
  };

  const handleStudentSubmit = async (e) => {
    e.preventDefault();
    if (!subFile && !subContent.trim() && !subUrl.trim()) {
      toast.error('Submission incomplete', 'Upload a file, enter notes, or attach a URL.');
      return;
    }
    setSubmitting(true);
    try {
      const formData = new FormData();
      if (subFile) formData.append('file', subFile);
      if (subContent.trim()) formData.append('content', subContent.trim());
      if (subUrl.trim()) formData.append('submissionUrl', subUrl.trim());
      await assignmentApi.submit(assignment._id, formData);
      toast.success('Assignment submitted successfully');
      setSubFile(null);
      loadDetail();
    } catch (err) {
      toast.error('Submission failed', err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const openGradeModal = (sub) => {
    setGradingSub(sub);
    setGradeMarks(sub.marks ?? '');
    setGradeFeedback(sub.feedback || '');
  };

  const handleSaveGrade = async (e) => {
    e.preventDefault();
    if (!gradingSub) return;
    const numeric = Number(gradeMarks);
    if (Number.isNaN(numeric) || numeric < 0 || numeric > assignment.maxMarks) {
      toast.error('Invalid marks', `Marks must be between 0 and ${assignment.maxMarks}.`);
      return;
    }
    setSavingGrade(true);
    try {
      await assignmentApi.grade(gradingSub._id, {
        marks: numeric,
        feedback: gradeFeedback,
      });
      toast.success('Grade & feedback saved', 'Student has been notified.');
      setGradingSub(null);
      loadDetail();
    } catch (err) {
      toast.error('Failed to save grade', err.message);
    } finally {
      setSavingGrade(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading assignment details..." />;
  if (error || !assignment) {
    return <ErrorState title="Assignment unavailable" message={error} onRetry={loadDetail} />;
  }

  const isPastDue = new Date() > new Date(assignment.dueDate);
  const mySub = assignment.mySubmission;
  const studentCanSubmit =
    assignment.status === 'PUBLISHED' &&
    mySub?.status !== 'GRADED' &&
    (!isPastDue || assignment.allowLateSubmission);

  const gradedSubs = submissions.filter((s) => s.status === 'GRADED');
  const avgMarks =
    gradedSubs.length > 0
      ? (gradedSubs.reduce((acc, s) => acc + (s.marks || 0), 0) / gradedSubs.length).toFixed(1)
      : '0';

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Link to={`${portalBase}/assignments`}>
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-4 w-4" />
            Back to Assignments
          </Button>
        </Link>
      </div>

      <PageHeader
        title={assignment.title}
        description={`${assignment.subjectId?.code} — ${assignment.subjectId?.name} • ${assignment.courseId?.code || ''} Sem ${assignment.semester || ''} • Instructor: ${assignment.facultyId?.user?.name || 'Faculty'}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge status={assignment.status}>{assignment.status}</Badge>
            {isPastDue && (
              <Badge variant={assignment.allowLateSubmission ? 'secondary' : 'destructive'}>
                {assignment.allowLateSubmission ? 'Late Allowed' : 'Deadline Passed'}
              </Badge>
            )}
          </div>
        }
      />

      {/* Specification & Attachment Card */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Assignment Instructions & Resources</CardTitle>
          <CardDescription>
            Deadline: {new Date(assignment.dueDate).toLocaleString()} • Maximum Marks: {assignment.maxMarks}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Description</p>
            <p className="text-sm text-slate-800 whitespace-pre-line">{assignment.description}</p>
          </div>

          {assignment.instructions && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-indigo-700">Instructions</p>
              <p className="text-sm text-slate-700 whitespace-pre-line">{assignment.instructions}</p>
            </div>
          )}

          {assignment.attachmentUrl && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-indigo-200 bg-indigo-50/50 p-3.5">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-100 text-indigo-700">
                  <Paperclip className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {assignment.attachmentMetadata?.fileName || 'Assignment Attachment'}
                  </p>
                  <p className="text-xs text-slate-500">
                    {assignment.attachmentMetadata?.fileSize
                      ? `${formatBytes(assignment.attachmentMetadata.fileSize)} • `
                      : ''}
                    {assignment.attachmentMetadata?.mimeType || 'External link'}
                  </p>
                </div>
              </div>
              {assignment.attachmentMetadata?.storageProvider === 'external' ? (
                <a href={assignment.attachmentUrl} target="_blank" rel="noreferrer">
                  <Button variant="outline" size="sm">
                    <Download className="h-4 w-4" />
                    Open Resource
                  </Button>
                </a>
              ) : (
                <Button variant="outline" size="sm" onClick={handleAttachmentDownload}>
                  <Download className="h-4 w-4" />
                  Download Attachment
                </Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* STUDENT VIEW */}
      {isStudent && (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Upload Submission Card */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between text-base">
                <span>{mySub ? 'Update Submission' : 'Upload Your Submission'}</span>
                {mySub && <Badge status={mySub.status}>{mySub.status}</Badge>}
              </CardTitle>
              <CardDescription>
                Upload PDF, DOCX, ZIP, TXT, CSV, or image files up to 10 MB
              </CardDescription>
            </CardHeader>
            <CardContent>
              {!studentCanSubmit ? (
                <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
                  <div>
                    <p className="font-semibold">Submissions Locked</p>
                    <p className="mt-0.5">
                      {mySub?.status === 'GRADED'
                        ? 'Your submission has already been graded by faculty and cannot be modified.'
                        : assignment.status !== 'PUBLISHED'
                        ? 'This assignment is closed and no longer accepts submissions.'
                        : 'The submission deadline has passed and late submissions are disabled.'}
                    </p>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleStudentSubmit} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label>Submission File</Label>
                    <div className="flex items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3">
                      <Upload className="h-4 w-4 text-slate-500 shrink-0" />
                      <input
                        type="file"
                        accept={ALLOWED_EXTENSIONS.join(',')}
                        onChange={handleStudentFilePick}
                        className="text-xs text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-indigo-600 file:px-3 file:py-1 file:text-xs file:font-medium file:text-white hover:file:bg-indigo-700"
                      />
                    </div>
                    {subFile && (
                      <p className="text-xs font-medium text-indigo-700">
                        Ready to upload: {subFile.name} ({formatBytes(subFile.size)})
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label>Submission Notes / Answer Summary</Label>
                    <Textarea
                      rows={3}
                      value={subContent}
                      onChange={(e) => setSubContent(e.target.value)}
                      placeholder="Add notes, approach summary, or remarks for faculty..."
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label>External Link (GitHub / Portfolio — optional)</Label>
                    <Input
                      value={subUrl}
                      onChange={(e) => setSubUrl(e.target.value)}
                      placeholder="https://github.com/..."
                    />
                  </div>

                  <Button type="submit" disabled={submitting} className="w-full">
                    {submitting
                      ? 'Uploading & Submitting...'
                      : mySub
                      ? 'Resubmit Work'
                      : 'Submit Assignment'}
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>

          {/* Status, Marks, Feedback & Submission History */}
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Grade, Feedback & Current File</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {!mySub ? (
                  <EmptyState icon={FileText} title="No submission uploaded yet" />
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 border border-slate-200 p-3.5">
                      <div>
                        <p className="text-xs text-slate-500">Current Status</p>
                        <div className="mt-1 flex items-center gap-2">
                          <Badge status={mySub.status}>{mySub.status}</Badge>
                          <span className="text-xs text-slate-500">
                            Submitted {new Date(mySub.submittedAt).toLocaleString()}
                          </span>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-xs text-slate-500">Score</p>
                        <p className="text-lg font-bold text-indigo-700">
                          {mySub.status === 'GRADED'
                            ? `${mySub.marks} / ${assignment.maxMarks}`
                            : 'Pending'}
                        </p>
                      </div>
                    </div>

                    {mySub.feedback && (
                      <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3.5 space-y-1">
                        <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                          <MessageSquare className="h-3.5 w-3.5" />
                          Faculty Feedback
                        </p>
                        <p className="text-sm text-emerald-950">{mySub.feedback}</p>
                      </div>
                    )}

                    {mySub.submissionUrl && (
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 p-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-900">
                            {mySub.fileMetadata?.fileName || mySub.submissionUrl}
                          </p>
                          <p className="text-xs text-slate-500">
                            {mySub.fileMetadata?.fileSize ? formatBytes(mySub.fileMetadata.fileSize) : 'Link'}
                          </p>
                        </div>
                        {mySub.fileMetadata?.storageProvider === 'external' ? (
                          <a href={mySub.submissionUrl} target="_blank" rel="noreferrer">
                            <Button variant="outline" size="sm">Open Link</Button>
                          </a>
                        ) : (
                          <Button variant="outline" size="sm" onClick={() => handleSubmissionDownload(mySub)}>
                            <Download className="h-4 w-4" />
                            Download
                          </Button>
                        )}
                      </div>
                    )}
                  </>
                )}
              </CardContent>
            </Card>

            {mySub?.history?.length > 0 && (
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <History className="h-4 w-4 text-indigo-600" />
                    Submission History ({mySub.history.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {mySub.history
                    .slice()
                    .reverse()
                    .map((h) => (
                      <div key={h.version} className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-900">Version {h.version}</span>
                          <Badge status={h.status}>{h.status}</Badge>
                        </div>
                        <p className="text-slate-500">{new Date(h.submittedAt).toLocaleString()}</p>
                        {h.fileMetadata?.fileName && (
                          <p className="text-indigo-700 font-medium">{h.fileMetadata.fileName}</p>
                        )}
                        {h.content && <p className="text-slate-600">{h.content}</p>}
                      </div>
                    ))}
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}

      {/* FACULTY / ADMIN SUBMISSIONS & GRADING PANEL */}
      {isStaff && (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard title="Total Submissions" value={submissions.length} icon={CheckCircle2} accent="indigo" />
            <StatCard title="Graded" value={`${gradedSubs.length} / ${submissions.length}`} icon={Award} accent="emerald" />
            <StatCard title="Average Marks" value={`${avgMarks} / ${assignment.maxMarks}`} icon={Clock} accent="sky" />
          </div>

          <Card className="overflow-hidden">
            <CardHeader>
              <CardTitle>Student Submissions & Grading Table</CardTitle>
              <CardDescription>Download uploaded submissions, review history, and assign marks & feedback</CardDescription>
            </CardHeader>
            {submissions.length === 0 ? (
              <div className="p-8">
                <EmptyState icon={FileText} title="No student submissions received yet" />
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Student</TableHead>
                    <TableHead>Submitted</TableHead>
                    <TableHead>Attachment / Notes</TableHead>
                    <TableHead>History</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Marks</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {submissions.map((sub) => (
                    <TableRow key={sub._id}>
                      <TableCell>
                        <p className="font-medium text-slate-900">{sub.studentId?.user?.name || 'Student'}</p>
                        <p className="text-xs text-slate-500">
                          {sub.studentId?.studentId} • Sec {sub.studentId?.section || 'A'}
                        </p>
                      </TableCell>
                      <TableCell className="text-xs text-slate-600">
                        {formatDate(sub.submittedAt)}
                      </TableCell>
                      <TableCell className="space-y-1">
                        {sub.submissionUrl ? (
                          sub.fileMetadata?.storageProvider === 'external' ? (
                            <a
                              href={sub.submissionUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-700 hover:underline"
                            >
                              <Paperclip className="h-3.5 w-3.5" />
                              External Link
                            </a>
                          ) : (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleSubmissionDownload(sub)}
                              className="h-7 text-xs"
                            >
                              <Download className="h-3.5 w-3.5" />
                              {sub.fileMetadata?.fileName || 'Download'}
                            </Button>
                          )
                        ) : (
                          <span className="text-xs text-slate-400">Text only</span>
                        )}
                        {sub.content && (
                          <p className="text-xs text-slate-600 max-w-xs truncate" title={sub.content}>
                            {sub.content}
                          </p>
                        )}
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setHistorySub(sub)}
                          className="h-7 text-xs"
                        >
                          <History className="h-3.5 w-3.5" />
                          {sub.history?.length || 1} v
                        </Button>
                      </TableCell>
                      <TableCell><Badge status={sub.status}>{sub.status}</Badge></TableCell>
                      <TableCell className="font-semibold text-slate-900">
                        {sub.marks !== null && sub.marks !== undefined
                          ? `${sub.marks} / ${assignment.maxMarks}`
                          : '—'}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" onClick={() => openGradeModal(sub)}>
                          {sub.status === 'GRADED' ? 'Update Grade' : 'Grade'}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>
        </>
      )}

      {/* Faculty Grade Submission Modal */}
      <Dialog open={!!gradingSub} onOpenChange={(o) => !o && setGradingSub(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Grade Submission</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveGrade} className="space-y-4">
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
              <p className="font-semibold text-slate-900">
                {gradingSub?.studentId?.user?.name} ({gradingSub?.studentId?.studentId})
              </p>
              <p className="text-slate-500">
                Submitted: {gradingSub?.submittedAt ? new Date(gradingSub.submittedAt).toLocaleString() : ''} • Status: {gradingSub?.status}
              </p>
              {gradingSub?.content && <p className="text-slate-700 pt-1">Notes: {gradingSub.content}</p>}
            </div>

            <div className="space-y-1.5">
              <Label>Marks (0 – {assignment.maxMarks})</Label>
              <Input
                type="number"
                min={0}
                max={assignment.maxMarks}
                step="0.5"
                required
                value={gradeMarks}
                onChange={(e) => setGradeMarks(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Faculty Feedback</Label>
              <Textarea
                rows={3}
                value={gradeFeedback}
                onChange={(e) => setGradeFeedback(e.target.value)}
                placeholder="Provide constructive feedback for the student..."
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setGradingSub(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={savingGrade}>
                {savingGrade ? 'Saving...' : 'Save Grade & Feedback'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Submission History Viewer Modal */}
      <Dialog open={!!historySub} onOpenChange={(o) => !o && setHistorySub(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Submission Version History</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 max-h-80 overflow-y-auto">
            <p className="text-xs text-slate-500">
              {historySub?.studentId?.user?.name} ({historySub?.studentId?.studentId})
            </p>
            {(historySub?.history || []).map((h) => (
              <div key={h.version} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900">Version {h.version}</span>
                  <Badge status={h.status}>{h.status}</Badge>
                </div>
                <p className="text-slate-500">{new Date(h.submittedAt).toLocaleString()}</p>
                {h.fileMetadata?.fileName && (
                  <p className="font-medium text-indigo-700">
                    {h.fileMetadata.fileName} ({formatBytes(h.fileMetadata.fileSize)})
                  </p>
                )}
                {h.content && <p className="text-slate-700">{h.content}</p>}
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setHistorySub(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
