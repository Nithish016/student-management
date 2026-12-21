import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  CalendarClock,
  Clock,
  MapPin,
  Plus,
  Pencil,
  Trash2,
  BookOpen,
  UserCheck,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import {
  timetableApi,
  departmentApi,
  courseApi,
  subjectApi,
  facultyApi,
} from '@/services/edumanageApi';
import { PageHeader } from '@/components/common/PageHeader';
import { StatCard } from '@/components/common/StatCard';
import { EmptyState } from '@/components/common/EmptyState';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';

const DAYS = [
  { key: 'MONDAY', short: 'Mon', label: 'Monday' },
  { key: 'TUESDAY', short: 'Tue', label: 'Tuesday' },
  { key: 'WEDNESDAY', short: 'Wed', label: 'Wednesday' },
  { key: 'THURSDAY', short: 'Thu', label: 'Thursday' },
  { key: 'FRIDAY', short: 'Fri', label: 'Friday' },
  { key: 'SATURDAY', short: 'Sat', label: 'Saturday' },
];

const DEFAULT_TIME_SLOTS = [
  { startTime: '09:00', endTime: '10:00' },
  { startTime: '10:00', endTime: '11:00' },
  { startTime: '11:15', endTime: '12:15' },
  { startTime: '12:15', endTime: '13:15' },
  { startTime: '14:00', endTime: '15:00' },
  { startTime: '15:00', endTime: '16:00' },
];

const SECTIONS = ['A', 'B', 'C', 'D'];
const SEMESTERS = [1, 2, 3, 4, 5, 6, 7, 8];

const SUBJECT_THEMES = [
  { card: 'border-l-indigo-600 bg-indigo-50/70 hover:bg-indigo-50', pill: 'bg-indigo-100 text-indigo-800 border-indigo-200', dot: 'bg-indigo-600' },
  { card: 'border-l-emerald-600 bg-emerald-50/70 hover:bg-emerald-50', pill: 'bg-emerald-100 text-emerald-800 border-emerald-200', dot: 'bg-emerald-600' },
  { card: 'border-l-sky-600 bg-sky-50/70 hover:bg-sky-50', pill: 'bg-sky-100 text-sky-800 border-sky-200', dot: 'bg-sky-600' },
  { card: 'border-l-amber-600 bg-amber-50/70 hover:bg-amber-50', pill: 'bg-amber-100 text-amber-800 border-amber-200', dot: 'bg-amber-600' },
  { card: 'border-l-violet-600 bg-violet-50/70 hover:bg-violet-50', pill: 'bg-violet-100 text-violet-800 border-violet-200', dot: 'bg-violet-600' },
  { card: 'border-l-rose-600 bg-rose-50/70 hover:bg-rose-50', pill: 'bg-rose-100 text-rose-800 border-rose-200', dot: 'bg-rose-600' },
  { card: 'border-l-cyan-600 bg-cyan-50/70 hover:bg-cyan-50', pill: 'bg-cyan-100 text-cyan-800 border-cyan-200', dot: 'bg-cyan-600' },
  { card: 'border-l-teal-600 bg-teal-50/70 hover:bg-teal-50', pill: 'bg-teal-100 text-teal-800 border-teal-200', dot: 'bg-teal-600' },
];

const getSubjectTheme = (codeOrId = '') => {
  const str = String(codeOrId);
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return SUBJECT_THEMES[hash % SUBJECT_THEMES.length];
};

const toMinutes = (hhmm = '') => {
  const parts = String(hhmm).split(':').map(Number);
  if (parts.length !== 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) return -1;
  return parts[0] * 60 + parts[1];
};

const getTodayDayKey = () => {
  const idx = new Date().getDay();
  const names = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
  return names[idx];
};

const timetableFormSchema = z
  .object({
    departmentId: z.string().min(1, 'Department is required'),
    courseId: z.string().min(1, 'Course is required'),
    semester: z.coerce.number().int().min(1).max(12),
    section: z.string().min(1, 'Section is required'),
    subjectId: z.string().min(1, 'Subject is required'),
    facultyId: z.string().min(1, 'Faculty member is required'),
    dayOfWeek: z.enum(['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY']),
    startTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Valid HH:mm start time required'),
    endTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Valid HH:mm end time required'),
    roomNumber: z.string().trim().min(1, 'Classroom / room number is required'),
    academicYear: z.string().trim().default('2026-2027'),
    status: z.enum(['ACTIVE', 'CANCELLED']).default('ACTIVE'),
  })
  .refine((d) => toMinutes(d.startTime) < toMinutes(d.endTime), {
    message: 'End time must be later than start time',
    path: ['endTime'],
  });

export function TimetablePage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const isAdmin = user?.role === 'ADMIN';
  const isFaculty = user?.role === 'FACULTY';
  const isStudent = user?.role === 'STUDENT';

  const systemTodayKey = useMemo(() => getTodayDayKey(), []);
  const initialSelectedDay = systemTodayKey === 'SUNDAY' ? 'MONDAY' : systemTodayKey;

  const [slots, setSlots] = useState([]);
  const [todaySlots, setTodaySlots] = useState([]);
  const [todayMeta, setTodayMeta] = useState({ todayDay: systemTodayKey, isWeekend: systemTodayKey === 'SUNDAY' });
  const [loading, setLoading] = useState(true);

  // Admin master options
  const [departments, setDepartments] = useState([]);
  const [courses, setCourses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [facultyList, setFacultyList] = useState([]);

  // Filters (for Admin class/department lookup + Faculty/Student optional day focus)
  const [filters, setFilters] = useState({
    departmentId: '',
    courseId: '',
    semester: '',
    section: '',
    facultyId: '',
  });
  const [selectedDay, setSelectedDay] = useState(initialSelectedDay);
  const [weekOffset, setWeekOffset] = useState(0);

  // Admin Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingSlot, setEditingSlot] = useState(null);
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(timetableFormSchema),
  });

  const formDept = watch('departmentId');
  const formCourse = watch('courseId');
  const formSemester = watch('semester');
  const formSubject = watch('subjectId');

  // Auto-suggest assigned faculty when creating a new slot and picking a subject
  useEffect(() => {
    if (!modalOpen || editingSlot || !formSubject) return;
    const sub = subjects.find((s) => s._id === formSubject);
    if (sub?.faculty) {
      setValue('facultyId', sub.faculty._id || sub.faculty);
    }
  }, [formSubject, subjects, modalOpen, editingSlot, setValue]);

  const loadTimetable = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (isAdmin) {
        if (filters.departmentId) params.departmentId = filters.departmentId;
        if (filters.courseId) params.courseId = filters.courseId;
        if (filters.semester) params.semester = filters.semester;
        if (filters.section) params.section = filters.section;
        if (filters.facultyId) params.facultyId = filters.facultyId;
        params.status = 'ALL';
      }
      const [weeklyRes, todayRes] = await Promise.all([
        timetableApi.list(params),
        timetableApi.today(params),
      ]);
      setSlots(weeklyRes.data || []);
      setTodaySlots(todayRes.data || []);
      if (todayRes.meta) setTodayMeta(todayRes.meta);
    } catch (err) {
      toast.error('Failed to load timetable', err.message);
    } finally {
      setLoading(false);
    }
  }, [isAdmin, filters, toast]);

  useEffect(() => {
    loadTimetable();
  }, [loadTimetable]);

  useEffect(() => {
    if (!isAdmin) return;
    Promise.all([
      departmentApi.list({ all: 'true' }),
      courseApi.list({ all: 'true' }),
      subjectApi.list({ all: 'true' }),
      facultyApi.list({ all: 'true' }),
    ])
      .then(([deptRes, courseRes, subRes, facRes]) => {
        setDepartments(deptRes.data || []);
        setCourses(courseRes.data || []);
        setSubjects(subRes.data || []);
        setFacultyList(facRes.data || []);
      })
      .catch(() => {});
  }, [isAdmin]);

  // Compute unique sorted time rows combining defaults + actual DB slots
  const timeRows = useMemo(() => {
    const map = new Map();
    for (const base of DEFAULT_TIME_SLOTS) {
      map.set(`${base.startTime}-${base.endTime}`, base);
    }
    for (const slot of slots) {
      const key = `${slot.startTime}-${slot.endTime}`;
      if (!map.has(key)) {
        map.set(key, { startTime: slot.startTime, endTime: slot.endTime });
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => toMinutes(a.startTime) - toMinutes(b.startTime)
    );
  }, [slots]);

  // Distinct subject legend items present in current schedule
  const subjectLegend = useMemo(() => {
    const seen = new Map();
    for (const s of slots) {
      const code = s.subjectId?.code;
      if (code && !seen.has(code)) {
        seen.set(code, {
          code,
          name: s.subjectId?.name,
          credits: s.subjectId?.credits,
          theme: getSubjectTheme(code),
        });
      }
    }
    return Array.from(seen.values());
  }, [slots]);

  const weekLabel = useMemo(() => {
    const now = new Date();
    const diffToMon = (now.getDay() + 6) % 7;
    const monday = new Date(now);
    monday.setDate(now.getDate() - diffToMon + weekOffset * 7);
    const saturday = new Date(monday);
    saturday.setDate(monday.getDate() + 5);
    const fmt = (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    return `${fmt(monday)} – ${fmt(saturday)}, ${saturday.getFullYear()}`;
  }, [weekOffset]);

  const daySchedule = useMemo(
    () => slots.filter((s) => s.dayOfWeek === selectedDay),
    [slots, selectedDay]
  );

  const navigateDay = (step) => {
    const idx = DAYS.findIndex((d) => d.key === selectedDay);
    const nextIdx = (idx + step + DAYS.length) % DAYS.length;
    setSelectedDay(DAYS[nextIdx].key);
  };

  const openCreateModal = (preset = {}) => {
    setEditingSlot(null);
    setServerError('');
    const defaultDept = preset.departmentId || filters.departmentId || departments[0]?._id || '';
    const matchingCourses = courses.filter(
      (c) => !defaultDept || String(c.department?._id || c.department) === defaultDept
    );
    const defaultCourse = preset.courseId || filters.courseId || matchingCourses[0]?._id || '';
    const defaultSemester = Number(preset.semester || filters.semester || 1);
    const matchingSubs = subjects.filter(
      (s) =>
        (!defaultCourse || String(s.course?._id || s.course) === defaultCourse) &&
        (!defaultSemester || Number(s.semester) === defaultSemester)
    );
    const fallbackSub = matchingSubs[0] || subjects[0];

    reset({
      departmentId: defaultDept,
      courseId: defaultCourse,
      semester: defaultSemester,
      section: preset.section || filters.section || 'A',
      subjectId: fallbackSub?._id || '',
      facultyId: fallbackSub?.faculty?._id || fallbackSub?.faculty || facultyList[0]?._id || '',
      dayOfWeek: preset.dayOfWeek || (selectedDay || 'MONDAY'),
      startTime: preset.startTime || '09:00',
      endTime: preset.endTime || '10:00',
      roomNumber: preset.roomNumber || 'CS-101',
      academicYear: '2026-2027',
      status: 'ACTIVE',
    });
    setModalOpen(true);
  };

  const openEditModal = (slot) => {
    setEditingSlot(slot);
    setServerError('');
    reset({
      departmentId: slot.departmentId?._id || slot.departmentId || '',
      courseId: slot.courseId?._id || slot.courseId || '',
      semester: slot.semester,
      section: slot.section || 'A',
      subjectId: slot.subjectId?._id || slot.subjectId || '',
      facultyId: slot.facultyId?._id || slot.facultyId || '',
      dayOfWeek: slot.dayOfWeek,
      startTime: slot.startTime,
      endTime: slot.endTime,
      roomNumber: slot.roomNumber,
      academicYear: slot.academicYear || '2026-2027',
      status: slot.status || 'ACTIVE',
    });
    setModalOpen(true);
  };

  const onSaveSlot = async (values) => {
    setSaving(true);
    setServerError('');
    try {
      if (editingSlot) {
        await timetableApi.update(editingSlot._id, values);
        toast.success('Timetable slot updated');
      } else {
        await timetableApi.create(values);
        toast.success('Timetable slot created');
      }
      setModalOpen(false);
      loadTimetable();
    } catch (err) {
      setServerError(err.message || 'Conflict or validation error');
      toast.error('Could not save timetable slot', err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSlot = async (slot) => {
    try {
      await timetableApi.remove(slot._id);
      toast.success('Timetable slot deleted');
      loadTimetable();
    } catch (err) {
      toast.error('Failed to delete slot', err.message);
    }
  };

  const modalCourses = useMemo(
    () =>
      courses.filter(
        (c) => !formDept || String(c.department?._id || c.department) === String(formDept)
      ),
    [courses, formDept]
  );

  const modalSubjects = useMemo(
    () =>
      subjects.filter((s) => {
        if (formCourse && String(s.course?._id || s.course) !== String(formCourse)) return false;
        if (formSemester && Number(s.semester) !== Number(formSemester)) return false;
        return true;
      }),
    [subjects, formCourse, formSemester]
  );

  const activeRoomsCount = useMemo(
    () => new Set(slots.filter((s) => s.status === 'ACTIVE').map((s) => s.roomNumber)).size,
    [slots]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={
          isAdmin
            ? 'Timetable Management'
            : isFaculty
            ? 'My Teaching Timetable'
            : 'My Class Timetable'
        }
        description={
          isAdmin
            ? 'Build conflict-free weekly schedules across departments, courses, semesters, and sections.'
            : isFaculty
            ? 'View your personal weekly teaching timetable and today’s assigned lecture rooms.'
            : 'View your weekly class schedule, today’s classes, assigned faculty, and classroom locations.'
        }
        actions={
          isAdmin ? (
            <Button onClick={() => openCreateModal()}>
              <Plus className="h-4 w-4" />
              Add Timetable Slot
            </Button>
          ) : null
        }
      />

      {/* Quick Summary KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Weekly Classes"
          value={slots.filter((s) => s.status === 'ACTIVE').length}
          subtitle="Active scheduled periods"
          icon={CalendarClock}
          accent="indigo"
        />
        <StatCard
          title={`Today's Classes (${todayMeta.todayDay})`}
          value={todaySlots.length}
          subtitle={todayMeta.isWeekend ? 'Weekend — no classes' : 'Scheduled for today'}
          icon={Clock}
          accent="emerald"
        />
        <StatCard
          title="Subjects Scheduled"
          value={subjectLegend.length}
          subtitle="Distinct courses/subjects"
          icon={BookOpen}
          accent="sky"
        />
        <StatCard
          title="Classrooms Used"
          value={activeRoomsCount}
          subtitle="Assigned lecture rooms"
          icon={MapPin}
          accent="amber"
        />
      </div>

      {/* Today's Classes Spotlight */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarDays className="h-4 w-4 text-indigo-600" />
              Today’s Schedule — {todayMeta.todayDay}
            </CardTitle>
            <CardDescription>
              {todayMeta.isWeekend
                ? 'Sunday has no regular classes scheduled.'
                : todaySlots.length > 0
                ? `${todaySlots.length} session${todaySlots.length > 1 ? 's' : ''} scheduled for today`
                : 'No classes scheduled for today under current filters.'}
            </CardDescription>
          </div>
          {systemTodayKey !== 'SUNDAY' && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSelectedDay(systemTodayKey)}
            >
              Jump to {systemTodayKey.slice(0, 3)}
            </Button>
          )}
        </CardHeader>
        {todaySlots.length > 0 && (
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {todaySlots.map((slot) => {
                const theme = getSubjectTheme(slot.subjectId?.code || slot.subjectId?._id);
                return (
                  <div
                    key={slot._id}
                    className={`rounded-xl border border-slate-200 border-l-4 p-3.5 transition-colors ${theme.card}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`rounded-md border px-2 py-0.5 font-mono text-xs font-semibold ${theme.pill}`}>
                        {slot.subjectId?.code}
                      </span>
                      <span className="text-xs font-semibold text-slate-700">
                        {slot.startTime} – {slot.endTime}
                      </span>
                    </div>
                    <p className="mt-2 text-sm font-semibold text-slate-900">
                      {slot.subjectId?.name}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-slate-500" />
                        Room {slot.roomNumber}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <UserCheck className="h-3.5 w-3.5 text-slate-500" />
                        {slot.facultyId?.user?.name || 'Faculty'}
                      </span>
                      <span className="text-slate-500">
                        {slot.courseId?.code} • Sem {slot.semester} ({slot.section})
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        )}
      </Card>

      {/* Admin Department & Class Filter Bar */}
      {isAdmin && (
        <Card className="p-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <select
              className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
              value={filters.departmentId}
              onChange={(e) =>
                setFilters((f) => ({ ...f, departmentId: e.target.value, courseId: '' }))
              }
            >
              <option value="">All Departments</option>
              {departments.map((d) => (
                <option key={d._id} value={d._id}>{d.code} — {d.name}</option>
              ))}
            </select>

            <select
              className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
              value={filters.courseId}
              onChange={(e) => setFilters((f) => ({ ...f, courseId: e.target.value }))}
            >
              <option value="">All Courses</option>
              {courses
                .filter(
                  (c) =>
                    !filters.departmentId ||
                    String(c.department?._id || c.department) === filters.departmentId
                )
                .map((c) => (
                  <option key={c._id} value={c._id}>{c.code} — {c.name}</option>
                ))}
            </select>

            <select
              className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
              value={filters.semester}
              onChange={(e) => setFilters((f) => ({ ...f, semester: e.target.value }))}
            >
              <option value="">All Semesters</option>
              {SEMESTERS.map((sem) => (
                <option key={sem} value={sem}>Semester {sem}</option>
              ))}
            </select>

            <select
              className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
              value={filters.section}
              onChange={(e) => setFilters((f) => ({ ...f, section: e.target.value }))}
            >
              <option value="">All Sections</option>
              {SECTIONS.map((sec) => (
                <option key={sec} value={sec}>Section {sec}</option>
              ))}
            </select>

            <select
              className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
              value={filters.facultyId}
              onChange={(e) => setFilters((f) => ({ ...f, facultyId: e.target.value }))}
            >
              <option value="">All Faculty</option>
              {facultyList.map((fac) => (
                <option key={fac._id} value={fac._id}>
                  {fac.user?.name} ({fac.employeeId})
                </option>
              ))}
            </select>

            <Button
              variant="outline"
              onClick={() =>
                setFilters({
                  departmentId: '',
                  courseId: '',
                  semester: '',
                  section: '',
                  facultyId: '',
                })
              }
            >
              Reset Filters
            </Button>
          </div>
        </Card>
      )}

      {/* Subject Color Indicator Legend */}
      {subjectLegend.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-500 mr-1">Subjects:</span>
          {subjectLegend.map((item) => (
            <span
              key={item.code}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${item.theme.pill}`}
            >
              <span className={`h-2 w-2 rounded-full ${item.theme.dot}`} />
              {item.code} — {item.name}
            </span>
          ))}
        </div>
      )}

      {/* Weekly Grid + Day Navigation Tabs */}
      <Tabs defaultValue="weekly">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <TabsList>
            <TabsTrigger value="weekly">Weekly Grid</TabsTrigger>
            <TabsTrigger value="daily">Day-by-Day View</TabsTrigger>
          </TabsList>

          {/* Week Navigation */}
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              onClick={() => setWeekOffset((w) => w - 1)}
              title="Previous Week"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <button
              type="button"
              onClick={() => setWeekOffset(0)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              {weekOffset === 0 ? `This Week (${weekLabel})` : weekLabel}
            </button>
            <Button
              variant="outline"
              size="icon"
              onClick={() => setWeekOffset((w) => w + 1)}
              title="Next Week"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Weekly Grid View */}
        <TabsContent value="weekly">
          <Card className="overflow-hidden">
            {loading ? (
              <LoadingSpinner label="Loading weekly timetable..." />
            ) : slots.length === 0 && !isAdmin ? (
              <div className="p-8">
                <EmptyState
                  icon={CalendarClock}
                  title="No timetable slots published yet"
                  description="Your weekly timetable will appear here once scheduled by administration."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[920px] border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50">
                      <th className="w-28 p-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Time Slot
                      </th>
                      {DAYS.map((day) => {
                        const isToday = day.key === todayMeta.todayDay;
                        return (
                          <th
                            key={day.key}
                            className={`p-3 text-left text-xs font-semibold uppercase tracking-wider border-l border-slate-200 ${
                              isToday ? 'bg-indigo-50/70 text-indigo-800' : 'text-slate-600'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span>{day.label}</span>
                              {isToday && (
                                <span className="rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                                  TODAY
                                </span>
                              )}
                            </div>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {timeRows.map((row) => (
                      <tr key={`${row.startTime}-${row.endTime}`} className="align-top">
                        <td className="p-3 text-xs font-semibold text-slate-700 bg-slate-50/50 whitespace-nowrap">
                          <div>{row.startTime}</div>
                          <div className="text-[11px] font-normal text-slate-400">to {row.endTime}</div>
                        </td>
                        {DAYS.map((day) => {
                          const cellSlots = slots.filter(
                            (s) =>
                              s.dayOfWeek === day.key &&
                              s.startTime === row.startTime &&
                              s.endTime === row.endTime
                          );
                          const isToday = day.key === todayMeta.todayDay;
                          return (
                            <td
                              key={day.key}
                              className={`border-l border-slate-200 p-2 min-w-[140px] ${
                                isToday ? 'bg-indigo-50/20' : ''
                              }`}
                            >
                              {cellSlots.length > 0 ? (
                                <div className="space-y-2">
                                  {cellSlots.map((slot) => {
                                    const theme = getSubjectTheme(slot.subjectId?.code || slot.subjectId?._id);
                                    const isCancelled = slot.status === 'CANCELLED';
                                    return (
                                      <div
                                        key={slot._id}
                                        className={`group relative rounded-lg border border-slate-200 border-l-4 p-2.5 text-xs transition-all ${
                                          isCancelled
                                            ? 'border-l-slate-400 bg-slate-100 opacity-65'
                                            : theme.card
                                        }`}
                                      >
                                        <div className="flex items-start justify-between gap-1">
                                          <span
                                            className={`inline-block rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${theme.pill}`}
                                          >
                                            {slot.subjectId?.code}
                                          </span>
                                          {isCancelled && (
                                            <Badge variant="secondary" className="text-[10px] px-1 py-0">
                                              CANCELLED
                                            </Badge>
                                          )}
                                          {isAdmin && (
                                            <div className="flex items-center gap-0.5 opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                                              <button
                                                type="button"
                                                onClick={() => openEditModal(slot)}
                                                className="rounded p-1 text-indigo-600 hover:bg-white"
                                                title="Edit slot"
                                              >
                                                <Pencil className="h-3 w-3" />
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => handleDeleteSlot(slot)}
                                                className="rounded p-1 text-rose-600 hover:bg-white"
                                                title="Delete slot"
                                              >
                                                <Trash2 className="h-3 w-3" />
                                              </button>
                                            </div>
                                          )}
                                        </div>
                                        <p className="mt-1 font-semibold text-slate-900 line-clamp-2">
                                          {slot.subjectId?.name}
                                        </p>
                                        <div className="mt-1.5 space-y-0.5 text-[11px] text-slate-600">
                                          <p className="flex items-center gap-1">
                                            <MapPin className="h-3 w-3 shrink-0 text-slate-400" />
                                            Room {slot.roomNumber}
                                          </p>
                                          {!isFaculty && (
                                            <p className="flex items-center gap-1 truncate">
                                              <UserCheck className="h-3 w-3 shrink-0 text-slate-400" />
                                              {slot.facultyId?.user?.name || 'TBA'}
                                            </p>
                                          )}
                                          {!isStudent && (
                                            <p className="text-[10px] font-medium text-slate-500">
                                              {slot.courseId?.code} • Sem {slot.semester} ({slot.section})
                                            </p>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              ) : isAdmin ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openCreateModal({
                                      dayOfWeek: day.key,
                                      startTime: row.startTime,
                                      endTime: row.endTime,
                                    })
                                  }
                                  className="flex h-16 w-full items-center justify-center rounded-lg border border-dashed border-transparent text-xs text-slate-400 transition-colors hover:border-indigo-300 hover:bg-indigo-50/40 hover:text-indigo-600"
                                  title={`Add slot on ${day.label} (${row.startTime}-${row.endTime})`}
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                </button>
                              ) : (
                                <div className="flex h-14 items-center justify-center text-[11px] text-slate-300">
                                  —
                                </div>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </TabsContent>

        {/* Day-by-Day Navigation View */}
        <TabsContent value="daily" className="space-y-4">
          <Card className="p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {DAYS.map((day) => {
                  const active = selectedDay === day.key;
                  const count = slots.filter((s) => s.dayOfWeek === day.key).length;
                  return (
                    <button
                      key={day.key}
                      type="button"
                      onClick={() => setSelectedDay(day.key)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {day.label} ({count})
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center gap-1">
                <Button variant="outline" size="sm" onClick={() => navigateDay(-1)}>
                  <ChevronLeft className="h-4 w-4" />
                  Prev Day
                </Button>
                <Button variant="outline" size="sm" onClick={() => navigateDay(1)}>
                  Next Day
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </Card>

          {loading ? (
            <LoadingSpinner />
          ) : daySchedule.length === 0 ? (
            <Card className="p-8">
              <EmptyState
                icon={CalendarClock}
                title={`No classes scheduled on ${selectedDay}`}
                action={
                  isAdmin ? (
                    <Button size="sm" onClick={() => openCreateModal({ dayOfWeek: selectedDay })}>
                      <Plus className="h-4 w-4" />
                      Schedule Class on {selectedDay}
                    </Button>
                  ) : null
                }
              />
            </Card>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {daySchedule.map((slot) => {
                const theme = getSubjectTheme(slot.subjectId?.code || slot.subjectId?._id);
                return (
                  <Card key={slot._id} className={`border-l-4 ${theme.card}`}>
                    <CardContent className="p-4 flex items-start justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`rounded border px-2 py-0.5 font-mono text-xs font-bold ${theme.pill}`}>
                            {slot.subjectId?.code}
                          </span>
                          <span className="text-xs font-semibold text-slate-700 inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5 text-indigo-600" />
                            {slot.startTime} – {slot.endTime}
                          </span>
                          {slot.status === 'CANCELLED' && <Badge variant="secondary">CANCELLED</Badge>}
                        </div>
                        <h4 className="text-base font-semibold text-slate-900">{slot.subjectId?.name}</h4>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-slate-400" />
                            Classroom {slot.roomNumber}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <UserCheck className="h-3.5 w-3.5 text-slate-400" />
                            {slot.facultyId?.user?.name || 'Faculty'}
                          </span>
                          <span>
                            {slot.departmentId?.code} • {slot.courseId?.code} • Sem {slot.semester} Sec {slot.section}
                          </span>
                          {slot.subjectId?.credits && (
                            <span>{slot.subjectId.credits} Credits</span>
                          )}
                        </div>
                      </div>
                      {isAdmin && (
                        <div className="flex shrink-0 items-center gap-1">
                          <Button variant="ghost" size="icon" onClick={() => openEditModal(slot)} title="Edit">
                            <Pencil className="h-4 w-4 text-indigo-600" />
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => handleDeleteSlot(slot)} title="Delete">
                            <Trash2 className="h-4 w-4 text-rose-600" />
                          </Button>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Admin Add / Edit Timetable Slot Modal */}
      {isAdmin && (
        <Dialog open={modalOpen} onOpenChange={setModalOpen}>
          <DialogContent className="max-w-xl">
            <DialogHeader>
              <DialogTitle>
                {editingSlot ? 'Edit Timetable Slot' : 'Assign Weekly Timetable Slot'}
              </DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit(onSaveSlot)} className="space-y-4">
              {serverError && (
                <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
                  <span>{serverError}</span>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Department</Label>
                  <select
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                    {...register('departmentId')}
                  >
                    <option value="">Select department</option>
                    {departments.map((d) => (
                      <option key={d._id} value={d._id}>{d.code} — {d.name}</option>
                    ))}
                  </select>
                  {errors.departmentId && (
                    <p className="text-xs text-rose-600">{errors.departmentId.message}</p>
                  )}
                </div>

                <div className="space-y-1">
                  <Label>Course</Label>
                  <select
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                    {...register('courseId')}
                  >
                    <option value="">Select course</option>
                    {modalCourses.map((c) => (
                      <option key={c._id} value={c._id}>{c.code} — {c.name}</option>
                    ))}
                  </select>
                  {errors.courseId && (
                    <p className="text-xs text-rose-600">{errors.courseId.message}</p>
                  )}
                </div>

                <div className="space-y-1">
                  <Label>Semester</Label>
                  <select
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                    {...register('semester')}
                  >
                    {SEMESTERS.map((s) => (
                      <option key={s} value={s}>Semester {s}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <Label>Section</Label>
                  <select
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                    {...register('section')}
                  >
                    {SECTIONS.map((sec) => (
                      <option key={sec} value={sec}>Section {sec}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <Label>Subject</Label>
                  <select
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                    {...register('subjectId')}
                  >
                    <option value="">Select subject</option>
                    {(modalSubjects.length > 0 ? modalSubjects : subjects).map((s) => (
                      <option key={s._id} value={s._id}>
                        {s.code} — {s.name} (Sem {s.semester})
                      </option>
                    ))}
                  </select>
                  {errors.subjectId && (
                    <p className="text-xs text-rose-600">{errors.subjectId.message}</p>
                  )}
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <Label>Faculty</Label>
                  <select
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                    {...register('facultyId')}
                  >
                    <option value="">Select faculty member</option>
                    {facultyList.map((fac) => (
                      <option key={fac._id} value={fac._id}>
                        {fac.user?.name} ({fac.employeeId} • {fac.department?.code || 'Faculty'})
                      </option>
                    ))}
                  </select>
                  {errors.facultyId && (
                    <p className="text-xs text-rose-600">{errors.facultyId.message}</p>
                  )}
                </div>

                <div className="space-y-1">
                  <Label>Day of Week</Label>
                  <select
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                    {...register('dayOfWeek')}
                  >
                    {DAYS.map((d) => (
                      <option key={d.key} value={d.key}>{d.label}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <Label>Classroom / Room Number</Label>
                  <Input {...register('roomNumber')} placeholder="CS-101" />
                  {errors.roomNumber && (
                    <p className="text-xs text-rose-600">{errors.roomNumber.message}</p>
                  )}
                </div>

                <div className="space-y-1">
                  <Label>Start Time (24h)</Label>
                  <Input type="time" {...register('startTime')} />
                  {errors.startTime && (
                    <p className="text-xs text-rose-600">{errors.startTime.message}</p>
                  )}
                </div>

                <div className="space-y-1">
                  <Label>End Time (24h)</Label>
                  <Input type="time" {...register('endTime')} />
                  {errors.endTime && (
                    <p className="text-xs text-rose-600">{errors.endTime.message}</p>
                  )}
                </div>

                <div className="space-y-1">
                  <Label>Academic Year</Label>
                  <Input {...register('academicYear')} placeholder="2026-2027" />
                </div>

                <div className="space-y-1">
                  <Label>Status</Label>
                  <select
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                    {...register('status')}
                  >
                    <option value="ACTIVE">Active</option>
                    <option value="CANCELLED">Cancelled</option>
                  </select>
                </div>
              </div>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? 'Validating & Saving...' : editingSlot ? 'Save Changes' : 'Create Slot'}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
