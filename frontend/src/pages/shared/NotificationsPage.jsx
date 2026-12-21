import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  CheckCheck,
  Plus,
  Trash2,
  Info,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Mail,
  Send,
  ExternalLink,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import {
  notificationApi,
  departmentApi,
  courseApi,
  subjectApi,
} from '@/services/edumanageApi';
import { PageHeader } from '@/components/common/PageHeader';
import { Pagination } from '@/components/common/Pagination';
import { EmptyState } from '@/components/common/EmptyState';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';
import { Card, CardContent } from '@/components/ui/card';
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

const TYPE_ICONS = {
  INFO: { icon: Info, cls: 'bg-sky-50 text-sky-600' },
  SUCCESS: { icon: CheckCircle2, cls: 'bg-emerald-50 text-emerald-600' },
  WARNING: { icon: AlertTriangle, cls: 'bg-amber-50 text-amber-600' },
  ALERT: { icon: AlertCircle, cls: 'bg-rose-50 text-rose-600' },
};

const CATEGORIES = [
  { value: 'ALL', label: 'All Categories' },
  { value: 'ASSIGNMENT', label: 'Assignments' },
  { value: 'TIMETABLE', label: 'Timetable' },
  { value: 'ATTENDANCE', label: 'Attendance' },
  { value: 'EXAMINATION', label: 'Examinations' },
  { value: 'RESULT', label: 'Results' },
  { value: 'FEE', label: 'Fee Reminders' },
  { value: 'GENERAL', label: 'General' },
];

export function NotificationsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const canSend = ['ADMIN', 'FACULTY'].includes(user?.role);
  const isAdmin = user?.role === 'ADMIN';
  const isFaculty = user?.role === 'FACULTY';

  const [notifications, setNotifications] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [readFilter, setReadFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  // Audience metadata for Admin / Faculty targeting
  const [departments, setDepartments] = useState([]);
  const [courses, setCourses] = useState([]);
  const [assignedSubjects, setAssignedSubjects] = useState([]);

  // Compose modal
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    title: '',
    message: '',
    category: 'GENERAL',
    type: 'INFO',
    targetRole: isAdmin ? 'ALL' : 'CLASS',
    targetDepartment: '',
    targetCourse: '',
    targetSemester: '',
    targetSection: '',
    sendEmail: true,
  });
  const [sending, setSending] = useState(false);

  // Admin SMTP / Test Email modal
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [emailStatusInfo, setEmailStatusInfo] = useState(null);
  const [testEmailTo, setTestEmailTo] = useState('');
  const [testingEmail, setTestingEmail] = useState(false);
  const [testResult, setTestResult] = useState(null);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page, limit: 10 };
      if (categoryFilter !== 'ALL') params.category = categoryFilter;
      if (readFilter !== 'all') params.readStatus = readFilter;
      const res = await notificationApi.list(params);
      setNotifications(res.data || []);
      setMeta(res.meta);
    } catch (err) {
      toast.error('Failed to load notifications', err.message);
    } finally {
      setLoading(false);
    }
  }, [page, categoryFilter, readFilter, toast]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    if (isAdmin) {
      Promise.all([
        departmentApi.list({ all: 'true' }),
        courseApi.list({ all: 'true' }),
        notificationApi.emailStatus().catch(() => null),
      ])
        .then(([deptRes, courseRes, emailRes]) => {
          setDepartments(deptRes.data || []);
          setCourses(courseRes.data || []);
          if (emailRes?.data) setEmailStatusInfo(emailRes.data);
          setTestEmailTo(user?.email || '');
        })
        .catch(() => {});
    } else if (isFaculty) {
      subjectApi
        .list({ all: 'true', mine: 'true' })
        .then((res) => setAssignedSubjects(res.data || []))
        .catch(() => {});
    }
  }, [isAdmin, isFaculty, user?.email]);

  const facultyClassOptions = useMemo(() => {
    const map = new Map();
    for (const sub of assignedSubjects) {
      const cId = sub.course?._id || sub.course;
      const cCode = sub.course?.code || 'Course';
      const key = `${cId}:${sub.semester}`;
      if (cId && !map.has(key)) {
        map.set(key, {
          key,
          courseId: cId,
          semester: sub.semester,
          label: `${cCode} — Sem ${sub.semester} (${sub.code})`,
        });
      }
    }
    return Array.from(map.values());
  }, [assignedSubjects]);

  const openComposeModal = () => {
    const firstClass = facultyClassOptions[0];
    setForm({
      title: '',
      message: '',
      category: 'GENERAL',
      type: 'INFO',
      targetRole: isAdmin ? 'ALL' : firstClass ? 'CLASS' : 'STUDENT',
      targetDepartment: departments[0]?._id || '',
      targetCourse: isFaculty ? firstClass?.courseId || '' : courses[0]?._id || '',
      targetSemester: isFaculty ? String(firstClass?.semester || '') : '',
      targetSection: '',
      sendEmail: true,
    });
    setModalOpen(true);
  };

  const markRead = async (id) => {
    try {
      await notificationApi.markRead(id);
      loadNotifications();
    } catch {
      // silent
    }
  };

  const markAllRead = async () => {
    try {
      await notificationApi.markAllRead();
      toast.success('All caught up', 'All notifications marked as read.');
      loadNotifications();
    } catch (err) {
      toast.error('Failed to mark read', err.message);
    }
  };

  const handleSend = async (e) => {
    e.preventDefault();
    setSending(true);
    try {
      const payload = {
        title: form.title,
        message: form.message,
        category: form.category,
        type: form.type,
        targetRole: form.targetRole,
        sendEmail: Boolean(form.sendEmail),
      };

      if (form.targetRole === 'DEPARTMENT') {
        payload.targetDepartment = form.targetDepartment;
      } else if (form.targetRole === 'CLASS') {
        payload.targetCourse = form.targetCourse;
        if (form.targetSemester) payload.targetSemester = Number(form.targetSemester);
        if (form.targetSection) payload.targetSection = form.targetSection;
      }

      await notificationApi.create(payload);
      toast.success(
        'Notification sent',
        form.sendEmail ? 'In-app notice posted and emails queued asynchronously.' : 'In-app notification posted.'
      );
      setModalOpen(false);
      loadNotifications();
    } catch (err) {
      toast.error('Failed to send notification', err.message);
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      await notificationApi.remove(id);
      toast.success('Notification removed');
      loadNotifications();
    } catch (err) {
      toast.error('Delete failed', err.message);
    }
  };

  const handleRunTestEmail = async (e) => {
    e.preventDefault();
    setTestingEmail(true);
    setTestResult(null);
    try {
      const res = await notificationApi.testEmail({ to: testEmailTo });
      setTestResult(res.data);
      toast.success('Test email executed', `Status: ${res.data?.status} (${res.data?.mode})`);
    } catch (err) {
      toast.error('Test email failed', err.message);
    } finally {
      setTestingEmail(false);
    }
  };

  const describeTarget = (n) => {
    if (n.targetRole === 'DEPARTMENT' && n.targetDepartment) {
      return `Dept: ${n.targetDepartment.code || n.targetDepartment.name}`;
    }
    if (n.targetRole === 'CLASS' && n.targetCourse) {
      return `Class: ${n.targetCourse.code || n.targetCourse.name}${n.targetSemester ? ` Sem ${n.targetSemester}` : ''}`;
    }
    return n.targetRole;
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications & Announcements"
        description={`You have ${meta?.unreadCount || 0} unread notifications across coursework, timetable, attendance, exams, and fees.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && (
              <Button variant="outline" onClick={() => setEmailModalOpen(true)}>
                <Mail className="h-4 w-4" />
                SMTP Test
              </Button>
            )}
            <Button variant="outline" onClick={markAllRead}>
              <CheckCheck className="h-4 w-4" />
              Mark All Read
            </Button>
            {canSend && (
              <Button onClick={openComposeModal}>
                <Plus className="h-4 w-4" />
                {isAdmin ? 'Send Announcement' : 'Notify Assigned Class'}
              </Button>
            )}
          </div>
        }
      />

      {/* Category & Read Status Filter Bar */}
      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.value}
                type="button"
                onClick={() => {
                  setCategoryFilter(cat.value);
                  setPage(1);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  categoryFilter === cat.value
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {[
              { id: 'all', label: 'All History' },
              { id: 'unread', label: 'Unread' },
              { id: 'read', label: 'Read' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setReadFilter(tab.id);
                  setPage(1);
                }}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium border transition-colors ${
                  readFilter === tab.id
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {loading ? (
        <LoadingSpinner />
      ) : notifications.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="No matching notifications"
          description="Assignment updates, timetable changes, exam schedules, and fee alerts will appear here."
        />
      ) : (
        <div className="space-y-3">
          {notifications.map((n) => {
            const cfg = TYPE_ICONS[n.type] || TYPE_ICONS.INFO;
            const Icon = cfg.icon;
            return (
              <Card
                key={n._id}
                className={`transition-all ${!n.isRead ? 'border-l-4 border-l-indigo-600 bg-indigo-50/20' : ''}`}
              >
                <CardContent className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 p-4">
                  <div className="flex items-start gap-3.5">
                    <div className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${cfg.cls}`}>
                      <Icon className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-slate-900">{n.title}</h3>
                        {!n.isRead && <Badge>New</Badge>}
                        <Badge variant="outline">{n.category || 'GENERAL'}</Badge>
                        <Badge variant="secondary">{describeTarget(n)}</Badge>
                        {canSend && n.sendEmail && (
                          <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                            <Mail className="h-3 w-3" />
                            Email: {n.emailStatus}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-sm text-slate-600">{n.message}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                        <span>{formatDate(n.createdAt)} • By {n.createdBy?.name || 'System'}</span>
                        {n.link && (
                          <Link
                            to={n.link}
                            className="inline-flex items-center gap-1 font-medium text-indigo-700 hover:underline"
                          >
                            Open Details
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0 self-end sm:self-start">
                    {!n.isRead && (
                      <Button variant="ghost" size="sm" onClick={() => markRead(n._id)}>
                        Mark read
                      </Button>
                    )}
                    {isAdmin && (
                      <Button variant="ghost" size="icon" onClick={() => handleDelete(n._id)}>
                        <Trash2 className="h-4 w-4 text-rose-600" />
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
          <Card className="overflow-hidden">
            <Pagination meta={meta} onPageChange={setPage} />
          </Card>
        </div>
      )}

      {/* Compose Announcement / Class Notification Modal */}
      {canSend && (
        <Dialog open={modalOpen} onOpenChange={setModalOpen}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>
                {isAdmin ? 'Broadcast Announcement' : 'Notify Assigned Class'}
              </DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSend} className="space-y-4">
              <div className="space-y-1.5">
                <Label>Title</Label>
                <Input
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="Important academic update..."
                  required
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Category</Label>
                  <select
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                    value={form.category}
                    onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                  >
                    {CATEGORIES.filter((c) => c.value !== 'ALL').map((c) => (
                      <option key={c.value} value={c.value}>{c.label}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label>Priority / Type</Label>
                  <select
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                    value={form.type}
                    onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}
                  >
                    <option value="INFO">Info</option>
                    <option value="SUCCESS">Success</option>
                    <option value="WARNING">Warning</option>
                    <option value="ALERT">Alert</option>
                  </select>
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Target Audience</Label>
                  <select
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                    value={form.targetRole}
                    onChange={(e) => setForm((f) => ({ ...f, targetRole: e.target.value }))}
                  >
                    {isAdmin && <option value="ALL">All Users (Students, Faculty, Admins)</option>}
                    {isAdmin && <option value="FACULTY">Faculty Only</option>}
                    {isAdmin && <option value="DEPARTMENT">Specific Department</option>}
                    <option value="CLASS">Specific Class (Course / Semester)</option>
                    <option value="STUDENT">All Students</option>
                  </select>
                </div>

                {isAdmin && form.targetRole === 'DEPARTMENT' && (
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label>Department</Label>
                    <select
                      className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                      value={form.targetDepartment}
                      onChange={(e) => setForm((f) => ({ ...f, targetDepartment: e.target.value }))}
                      required
                    >
                      <option value="">Select department</option>
                      {departments.map((d) => (
                        <option key={d._id} value={d._id}>{d.code} — {d.name}</option>
                      ))}
                    </select>
                  </div>
                )}

                {form.targetRole === 'CLASS' && (
                  isFaculty && facultyClassOptions.length > 0 ? (
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label>Assigned Class</Label>
                      <select
                        className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                        value={`${form.targetCourse}:${form.targetSemester}`}
                        onChange={(e) => {
                          const [courseId, sem] = e.target.value.split(':');
                          setForm((f) => ({ ...f, targetCourse: courseId, targetSemester: sem }));
                        }}
                      >
                        {facultyClassOptions.map((opt) => (
                          <option key={opt.key} value={opt.key}>{opt.label}</option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <>
                      <div className="space-y-1.5">
                        <Label>Course</Label>
                        <select
                          className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                          value={form.targetCourse}
                          onChange={(e) => setForm((f) => ({ ...f, targetCourse: e.target.value }))}
                          required
                        >
                          <option value="">Select course</option>
                          {courses.map((c) => (
                            <option key={c._id} value={c._id}>{c.code} — {c.name}</option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1.5">
                        <Label>Semester (Optional)</Label>
                        <Input
                          type="number"
                          min={1}
                          max={12}
                          placeholder="All semesters"
                          value={form.targetSemester}
                          onChange={(e) => setForm((f) => ({ ...f, targetSemester: e.target.value }))}
                        />
                      </div>
                    </>
                  )
                )}
              </div>

              <div className="space-y-1.5">
                <Label>Message</Label>
                <Textarea
                  rows={3}
                  value={form.message}
                  onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
                  placeholder="Write announcement details..."
                  required
                />
              </div>

              <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.sendEmail}
                  onChange={(e) => setForm((f) => ({ ...f, sendEmail: e.target.checked }))}
                  className="h-4 w-4 rounded accent-indigo-600"
                />
                Also send branded HTML email notification via SMTP (queued asynchronously)
              </label>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={sending}>
                  <Send className="h-4 w-4" />
                  {sending ? 'Sending...' : 'Send Notification'}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}

      {/* Admin Development / SMTP Email Test Modal */}
      {isAdmin && (
        <Dialog open={emailModalOpen} onOpenChange={setEmailModalOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Email Delivery & Development Test (Nodemailer)</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleRunTestEmail} className="space-y-4">
              {emailStatusInfo && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1">
                  <p><span className="font-semibold">SMTP Host:</span> {emailStatusInfo.smtpHost}</p>
                  <p><span className="font-semibold">From:</span> {emailStatusInfo.smtpFrom}</p>
                  <p><span className="font-semibold">SMTP Ready:</span> {emailStatusInfo.smtpConfigured ? 'Yes' : 'No (Development Ethereal fallback in dev mode)'}</p>
                </div>
              )}

              <div className="space-y-1.5">
                <Label>Test Recipient Email</Label>
                <Input
                  type="email"
                  required
                  value={testEmailTo}
                  onChange={(e) => setTestEmailTo(e.target.value)}
                  placeholder="developer@edumanage.edu"
                />
              </div>

              {testResult && (
                <div className="rounded-lg border border-indigo-200 bg-indigo-50 p-3 text-xs space-y-1">
                  <p className="font-semibold text-indigo-900">
                    Result: {testResult.status} ({testResult.mode})
                  </p>
                  {testResult.error && <p className="text-rose-700">{testResult.error}</p>}
                  {testResult.previewUrls?.[0] && (
                    <a
                      href={testResult.previewUrls[0]}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-indigo-700 hover:underline"
                    >
                      Open Ethereal Email Preview
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              )}

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setEmailModalOpen(false)}>Close</Button>
                <Button type="submit" disabled={testingEmail}>
                  <Mail className="h-4 w-4" />
                  {testingEmail ? 'Sending Test...' : 'Send Test Email'}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
