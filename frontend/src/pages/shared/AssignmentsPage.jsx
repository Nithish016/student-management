import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  FolderKanban,
  Plus,
  Clock,
  Paperclip,
  Award,
  Pencil,
  Trash2,
  ArrowRight,
  Search,
  Upload,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { assignmentApi, subjectApi } from '@/services/edumanageApi';
import { PageHeader } from '@/components/common/PageHeader';
import { StatCard } from '@/components/common/StatCard';
import { Pagination } from '@/components/common/Pagination';
import { EmptyState } from '@/components/common/EmptyState';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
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
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const toDatetimeLocalValue = (dateVal) => {
  const d = dateVal ? new Date(dateVal) : new Date(Date.now() + 7 * 86400000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const assignmentFormSchema = z.object({
  title: z.string().min(2, 'Title is required'),
  subjectId: z.string().min(1, 'Subject is required'),
  description: z.string().min(3, 'Description is required'),
  instructions: z.string().optional().default(''),
  dueDate: z.string().min(1, 'Deadline is required'),
  maxMarks: z.coerce.number().min(1).max(1000).default(100),
  allowLateSubmission: z.boolean().default(false),
  status: z.enum(['DRAFT', 'PUBLISHED', 'CLOSED']).default('PUBLISHED'),
  attachmentUrl: z.string().optional().default(''),
});

export function AssignmentsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const isStudent = user?.role === 'STUDENT';
  const isFaculty = user?.role === 'FACULTY';
  const isStaff = user?.role === 'FACULTY' || user?.role === 'ADMIN';
  const portalBase = `/${user?.role?.toLowerCase() || 'student'}`;

  const [assignments, setAssignments] = useState([]);
  const [meta, setMeta] = useState(null);
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ page: 1, subjectId: '', status: '', search: '' });

  // Create/Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [saving, setSaving] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(assignmentFormSchema),
  });

  const loadAssignments = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page: filters.page, limit: 9 };
      if (filters.subjectId) params.subjectId = filters.subjectId;
      if (filters.status) params.status = filters.status;
      if (filters.search) params.search = filters.search;
      const res = await assignmentApi.list(params);
      setAssignments(res.data || []);
      setMeta(res.meta);
    } catch (err) {
      toast.error('Failed to load assignments', err.message);
    } finally {
      setLoading(false);
    }
  }, [filters, toast]);

  useEffect(() => {
    loadAssignments();
  }, [loadAssignments]);

  useEffect(() => {
    subjectApi
      .list({ all: 'true', mine: isFaculty ? 'true' : undefined })
      .then((res) => setSubjects(res.data || []))
      .catch(() => {});
  }, [isFaculty]);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) {
      setSelectedFile(null);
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
      toast.error('File too large', 'Maximum allowed attachment size is 10 MB.');
      e.target.value = '';
      return;
    }
    setSelectedFile(file);
  };

  const openCreateModal = () => {
    setEditingItem(null);
    setSelectedFile(null);
    reset({
      title: '',
      subjectId: subjects[0]?._id || '',
      description: '',
      instructions: '',
      dueDate: toDatetimeLocalValue(),
      maxMarks: 100,
      allowLateSubmission: false,
      status: 'PUBLISHED',
      attachmentUrl: '',
    });
    setModalOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setSelectedFile(null);
    reset({
      title: item.title,
      subjectId: item.subjectId?._id || item.subjectId || '',
      description: item.description,
      instructions: item.instructions || '',
      dueDate: toDatetimeLocalValue(item.dueDate),
      maxMarks: item.maxMarks,
      allowLateSubmission: Boolean(item.allowLateSubmission),
      status: item.status,
      attachmentUrl: item.attachmentUrl || '',
    });
    setModalOpen(true);
  };

  const onSave = async (values) => {
    setSaving(true);
    try {
      const formData = new FormData();
      formData.append('title', values.title);
      formData.append('subjectId', values.subjectId);
      formData.append('description', values.description);
      formData.append('instructions', values.instructions || '');
      formData.append('dueDate', new Date(values.dueDate).toISOString());
      formData.append('maxMarks', String(values.maxMarks));
      formData.append('allowLateSubmission', String(Boolean(values.allowLateSubmission)));
      formData.append('status', values.status);
      if (values.attachmentUrl) formData.append('attachmentUrl', values.attachmentUrl);
      if (selectedFile) formData.append('attachment', selectedFile);

      if (editingItem) {
        await assignmentApi.update(editingItem._id, formData);
        toast.success('Assignment updated');
      } else {
        await assignmentApi.create(formData);
        toast.success('Assignment published', 'Students can now view instructions and submit work.');
      }
      setModalOpen(false);
      loadAssignments();
    } catch (err) {
      toast.error('Failed to save assignment', err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item) => {
    try {
      await assignmentApi.remove(item._id);
      toast.success('Assignment deleted');
      loadAssignments();
    } catch (err) {
      toast.error('Delete failed', err.message);
    }
  };

  const totalCount = meta?.total ?? assignments.length;
  const publishedCount = assignments.filter((a) => a.status === 'PUBLISHED').length;
  const gradedForStudent = assignments.filter((a) => a.mySubmission?.status === 'GRADED').length;
  const pendingForStudent = assignments.filter((a) => !a.mySubmission).length;
  const totalSubmissionsStaff = assignments.reduce((acc, a) => acc + (a.submissionCount || 0), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title={isStudent ? 'Course Assignments' : 'Assignment Management'}
        description={
          isStudent
            ? 'Browse subject assignments, download instructions, upload submissions, and check grades & feedback.'
            : 'Create coursework assignments with attachments, enforce deadlines, and grade student submissions.'
        }
        actions={
          isStaff ? (
            <Button onClick={openCreateModal} disabled={subjects.length === 0}>
              <Plus className="h-4 w-4" />
              Create Assignment
            </Button>
          ) : null
        }
      />

      {/* Summary Stats */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Assignments"
          value={totalCount}
          subtitle="Across visible subjects"
          icon={FolderKanban}
          accent="indigo"
        />
        <StatCard
          title="Active / Published"
          value={publishedCount}
          subtitle="Open coursework"
          icon={Clock}
          accent="sky"
        />
        {isStudent ? (
          <>
            <StatCard
              title="Pending Submission"
              value={pendingForStudent}
              subtitle="Not yet submitted on page"
              icon={AlertTriangle}
              accent="amber"
            />
            <StatCard
              title="Graded"
              value={gradedForStudent}
              subtitle="Feedback available"
              icon={Award}
              accent="emerald"
            />
          </>
        ) : (
          <>
            <StatCard
              title="Student Submissions"
              value={totalSubmissionsStaff}
              subtitle="Collected on current page"
              icon={CheckCircle2}
              accent="emerald"
            />
            <StatCard
              title="Assigned Subjects"
              value={subjects.length}
              subtitle="Available for assignments"
              icon={Award}
              accent="amber"
            />
          </>
        )}
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Search assignments..."
              className="pl-9"
              value={filters.search}
              onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value, page: 1 }))}
            />
          </div>

          <select
            className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
            value={filters.subjectId}
            onChange={(e) => setFilters((f) => ({ ...f, subjectId: e.target.value, page: 1 }))}
          >
            <option value="">All Subjects</option>
            {subjects.map((s) => (
              <option key={s._id} value={s._id}>
                {s.code} — {s.name}
              </option>
            ))}
          </select>

          <select
            className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
            value={filters.status}
            onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))}
          >
            <option value="">All Statuses</option>
            <option value="PUBLISHED">Published</option>
            {isStaff && <option value="DRAFT">Draft</option>}
            <option value="CLOSED">Closed</option>
          </select>

          <Button
            variant="outline"
            onClick={() => setFilters({ page: 1, subjectId: '', status: '', search: '' })}
          >
            Reset Filters
          </Button>
        </div>
      </Card>

      {/* Assignment Cards Grid */}
      {loading ? (
        <LoadingSpinner label="Loading assignments..." />
      ) : assignments.length === 0 ? (
        <Card className="p-8">
          <EmptyState
            icon={FolderKanban}
            title="No assignments found"
            description={
              isStaff
                ? 'Create your first subject assignment to share instructions and collect student submissions.'
                : 'No published assignments match your current filter.'
            }
            action={
              isStaff && subjects.length > 0 ? (
                <Button onClick={openCreateModal}>
                  <Plus className="h-4 w-4" />
                  Create Assignment
                </Button>
              ) : null
            }
          />
        </Card>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {assignments.map((item) => {
              const isPastDue = new Date() > new Date(item.dueDate);
              const mySub = item.mySubmission;

              return (
                <Card key={item._id} className="flex flex-col justify-between transition-shadow hover:shadow-md">
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between gap-2">
                      <span className="rounded-md bg-indigo-50 px-2 py-0.5 font-mono text-xs font-bold text-indigo-700">
                        {item.subjectId?.code || 'SUB'}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge status={item.status}>{item.status}</Badge>
                        {isStudent && mySub && <Badge status={mySub.status}>{mySub.status}</Badge>}
                      </div>
                    </div>
                    <CardTitle className="mt-2 text-base leading-snug">
                      <Link
                        to={`${portalBase}/assignments/${item._id}`}
                        className="hover:text-indigo-700 transition-colors"
                      >
                        {item.title}
                      </Link>
                    </CardTitle>
                    <CardDescription className="line-clamp-2 text-xs">
                      {item.description}
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="space-y-4 pt-0">
                    <div className="space-y-1.5 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1 font-medium">
                          <Clock className="h-3.5 w-3.5 text-slate-400" />
                          Due {formatDate(item.dueDate)}
                        </span>
                        {isPastDue ? (
                          <span className="font-semibold text-rose-600">
                            {item.allowLateSubmission ? 'Past Due (Late OK)' : 'Past Due'}
                          </span>
                        ) : (
                          <span className="font-medium text-emerald-700">Open</span>
                        )}
                      </div>
                      <div className="flex items-center justify-between">
                        <span>Max Marks: <strong className="text-slate-900">{item.maxMarks}</strong></span>
                        {item.attachmentUrl && (
                          <span className="inline-flex items-center gap-1 text-indigo-700 font-medium">
                            <Paperclip className="h-3 w-3" />
                            Attachment
                          </span>
                        )}
                      </div>

                      {isStudent ? (
                        <div className="border-t border-slate-200/80 pt-1.5 flex items-center justify-between">
                          <span>Your Result:</span>
                          {mySub?.status === 'GRADED' ? (
                            <span className="font-bold text-emerald-700">
                              {mySub.marks} / {item.maxMarks}
                            </span>
                          ) : mySub ? (
                            <span className="text-indigo-700 font-medium">Submitted • Pending Grade</span>
                          ) : (
                            <span className="text-amber-700 font-medium">Not Submitted</span>
                          )}
                        </div>
                      ) : (
                        <div className="border-t border-slate-200/80 pt-1.5 flex items-center justify-between">
                          <span>Submissions:</span>
                          <span className="font-semibold text-slate-900">
                            {item.submissionCount || 0} received • {item.gradedCount || 0} graded
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <Link to={`${portalBase}/assignments/${item._id}`} className="flex-1">
                        <Button variant="outline" size="sm" className="w-full">
                          {isStudent ? 'Open & Submit' : 'Review Submissions'}
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Button>
                      </Link>

                      {isStaff && (
                        <div className="flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => openEditModal(item)}
                            title="Edit Assignment"
                          >
                            <Pencil className="h-4 w-4 text-indigo-600" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleDelete(item)}
                            title="Delete Assignment"
                          >
                            <Trash2 className="h-4 w-4 text-rose-600" />
                          </Button>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
          <Pagination meta={meta} onPageChange={(page) => setFilters((f) => ({ ...f, page }))} />
        </>
      )}

      {/* Faculty / Admin Create or Edit Assignment Modal */}
      {isStaff && (
        <Dialog open={modalOpen} onOpenChange={setModalOpen}>
          <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{editingItem ? 'Edit Assignment' : 'Create Assignment'}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit(onSave)} className="space-y-4">
              <div className="space-y-1.5">
                <Label>Assignment Title</Label>
                <Input {...register('title')} placeholder="e.g., Balanced Search Trees Implementation" />
                {errors.title && <p className="text-xs text-rose-600">{errors.title.message}</p>}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Subject</Label>
                  <select
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                    {...register('subjectId')}
                  >
                    <option value="">Select assigned subject</option>
                    {subjects.map((s) => (
                      <option key={s._id} value={s._id}>
                        {s.code} — {s.name} (Sem {s.semester})
                      </option>
                    ))}
                  </select>
                  {errors.subjectId && <p className="text-xs text-rose-600">{errors.subjectId.message}</p>}
                </div>

                <div className="space-y-1.5">
                  <Label>Deadline</Label>
                  <Input type="datetime-local" {...register('dueDate')} />
                  {errors.dueDate && <p className="text-xs text-rose-600">{errors.dueDate.message}</p>}
                </div>

                <div className="space-y-1.5">
                  <Label>Maximum Marks</Label>
                  <Input type="number" min={1} max={1000} {...register('maxMarks')} />
                </div>

                <div className="space-y-1.5">
                  <Label>Status</Label>
                  <select
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                    {...register('status')}
                  >
                    <option value="PUBLISHED">Published</option>
                    <option value="DRAFT">Draft</option>
                    <option value="CLOSED">Closed</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Description</Label>
                <Textarea
                  rows={2}
                  {...register('description')}
                  placeholder="Summary of assignment goals and deliverables..."
                />
                {errors.description && <p className="text-xs text-rose-600">{errors.description.message}</p>}
              </div>

              <div className="space-y-1.5">
                <Label>Detailed Instructions</Label>
                <Textarea
                  rows={3}
                  {...register('instructions')}
                  placeholder="Step-by-step requirements, formatting guidelines, or rubric..."
                />
              </div>

              <div className="space-y-1.5">
                <Label>Upload Attachment (PDF, DOC, DOCX, ZIP, Images • Max 10 MB)</Label>
                <div className="flex items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3">
                  <Upload className="h-4 w-4 text-slate-500 shrink-0" />
                  <input
                    type="file"
                    accept={ALLOWED_EXTENSIONS.join(',')}
                    onChange={handleFileChange}
                    className="text-xs text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-indigo-600 file:px-3 file:py-1 file:text-xs file:font-medium file:text-white hover:file:bg-indigo-700"
                  />
                </div>
                {selectedFile && (
                  <p className="text-xs text-indigo-700 font-medium">
                    Selected: {selectedFile.name} ({formatBytes(selectedFile.size)})
                  </p>
                )}
                {!selectedFile && editingItem?.attachmentMetadata?.fileName && (
                  <p className="text-xs text-slate-500">
                    Current file: {editingItem.attachmentMetadata.fileName} ({formatBytes(editingItem.attachmentMetadata.fileSize)})
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label>Or External Attachment URL (optional)</Label>
                <Input {...register('attachmentUrl')} placeholder="https://..." />
              </div>

              <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  {...register('allowLateSubmission')}
                  className="h-4 w-4 rounded accent-indigo-600"
                />
                Allow late submissions after the deadline (marked as LATE)
              </label>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? 'Saving...' : editingItem ? 'Save Changes' : 'Publish Assignment'}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
