import React, { useEffect, useState, useCallback } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus, Search, Eye, Pencil, Trash2, Users, BookOpen, Phone, MapPin, Power } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useDebounce } from '@/hooks/useDebounce';
import { studentApi, departmentApi, courseApi } from '@/services/edumanageApi';
import { PageHeader } from '@/components/common/PageHeader';
import { Pagination } from '@/components/common/Pagination';
import { EmptyState } from '@/components/common/EmptyState';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { formatCurrency, formatDate } from '@/utils/formatters';

const studentFormSchema = z.object({
  name: z.string().min(2, 'Full name is required'),
  email: z.string().email('Valid email is required'),
  phone: z.string().optional(),
  password: z.string().optional(),
  studentId: z.string().optional(),
  department: z.string().min(1, 'Department is required'),
  course: z.string().min(1, 'Course is required'),
  semester: z.coerce.number().min(1).max(12),
  batch: z.string().min(2, 'Batch is required'),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER']),
  status: z.enum(['ACTIVE', 'INACTIVE', 'GRADUATED', 'SUSPENDED']),
  guardianName: z.string().optional(),
  guardianPhone: z.string().optional(),
  address: z.string().optional(),
});

export function StudentsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const isAdmin = user?.role === 'ADMIN';

  const [students, setStudents] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [departments, setDepartments] = useState([]);
  const [courses, setCourses] = useState([]);

  const [filters, setFilters] = useState({
    page: 1,
    limit: 10,
    search: '',
    department: '',
    course: '',
    semester: '',
    status: '',
    sort: 'createdAt:desc',
  });
  const debouncedSearch = useDebounce(filters.search, 300);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState(null);
  const [saving, setSaving] = useState(false);

  const [detailOpen, setDetailOpen] = useState(false);
  const [detailData, setDetailData] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(studentFormSchema),
  });

  const formDepartment = watch('department');
  const availableCourses = courses.filter(
    (c) => !formDepartment || c.department?._id === formDepartment || c.department === formDepartment
  );

  const loadLookups = useCallback(async () => {
    try {
      const [deptRes, courseRes] = await Promise.all([
        departmentApi.list({ all: 'true' }),
        courseApi.list({ all: 'true' }),
      ]);
      setDepartments(deptRes.data || []);
      setCourses(courseRes.data || []);
    } catch {
      // handled gracefully
    }
  }, []);

  const loadStudents = useCallback(async () => {
    setLoading(true);
    try {
      const [sortBy, sortOrder] = filters.sort.split(':');
      const params = {
        page: filters.page,
        limit: filters.limit,
        sortBy,
        sortOrder,
      };
      if (debouncedSearch) params.search = debouncedSearch;
      if (filters.department) params.department = filters.department;
      if (filters.course) params.course = filters.course;
      if (filters.semester) params.semester = filters.semester;
      if (filters.status) params.status = filters.status;

      const res = await studentApi.list(params);
      setStudents(res.data || []);
      setMeta(res.meta);
    } catch (err) {
      toast.error('Failed to load students', err.message);
    } finally {
      setLoading(false);
    }
  }, [filters.page, filters.limit, filters.department, filters.course, filters.semester, filters.status, filters.sort, debouncedSearch, toast]);

  useEffect(() => {
    loadLookups();
  }, [loadLookups]);

  useEffect(() => {
    loadStudents();
  }, [loadStudents]);

  const openCreateModal = () => {
    setEditingStudent(null);
    const defaultDept = departments[0]?._id || '';
    const defaultCourse =
      courses.find((c) => c.department?._id === defaultDept)?._id || courses[0]?._id || '';
    reset({
      name: '',
      email: '',
      phone: '',
      password: 'Password@123',
      studentId: '',
      department: defaultDept,
      course: defaultCourse,
      semester: 1,
      batch: '2026-2030',
      gender: 'OTHER',
      status: 'ACTIVE',
      guardianName: '',
      guardianPhone: '',
      address: '',
    });
    setModalOpen(true);
  };

  const openEditModal = (stu) => {
    setEditingStudent(stu);
    reset({
      name: stu.user?.name || '',
      email: stu.user?.email || '',
      phone: stu.user?.phone || '',
      studentId: stu.studentId || '',
      department: stu.department?._id || '',
      course: stu.course?._id || '',
      semester: stu.semester || 1,
      batch: stu.batch || '2026-2030',
      gender: stu.gender || 'OTHER',
      status: stu.status || 'ACTIVE',
      guardianName: stu.guardianName || '',
      guardianPhone: stu.guardianPhone || '',
      address: stu.address || '',
    });
    setModalOpen(true);
  };

  const openDetailModal = async (stu) => {
    setDetailOpen(true);
    setDetailLoading(true);
    try {
      const res = await studentApi.get(stu._id);
      setDetailData(res.data);
    } catch (err) {
      toast.error('Could not load student profile', err.message);
      setDetailOpen(false);
    } finally {
      setDetailLoading(false);
    }
  };

  const onSubmit = async (values) => {
    setSaving(true);
    try {
      const payload = { ...values };
      if (!payload.studentId) delete payload.studentId;
      if (editingStudent) {
        delete payload.password;
        await studentApi.update(editingStudent._id, payload);
        toast.success('Student updated', `${values.name}'s record has been updated.`);
      } else {
        await studentApi.create(payload);
        toast.success('Student enrolled', `${values.name} has been added to EduManage.`);
      }
      setModalOpen(false);
      loadStudents();
    } catch (err) {
      toast.error('Operation failed', err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (stu) => {
    try {
      const res = await studentApi.toggleStatus(stu._id);
      toast.success(res.message);
      loadStudents();
    } catch (err) {
      toast.error('Status update failed', err.message);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await studentApi.remove(deleteTarget._id);
      toast.success('Student deleted', 'Student and linked records removed.');
      setDeleteTarget(null);
      loadStudents();
    } catch (err) {
      toast.error('Delete failed', err.message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={isAdmin ? 'Student Management' : 'Assigned Students'}
        description={
          isAdmin
            ? 'Manage student admissions, unique IDs, department & course allocation, and academic profiles.'
            : 'View students enrolled in your assigned courses and monitor their academic progress.'
        }
        actions={
          isAdmin && (
            <Button onClick={openCreateModal}>
              <Plus className="h-4 w-4" />
              Enroll Student
            </Button>
          )
        }
      />

      {/* Search, Filter & Sort Bar */}
      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Search name, email, student ID, batch..."
              className="pl-9"
              value={filters.search}
              onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value, page: 1 }))}
            />
          </div>

          <select
            className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
            value={filters.department}
            onChange={(e) => setFilters((f) => ({ ...f, department: e.target.value, course: '', page: 1 }))}
          >
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d._id} value={d._id}>
                {d.code} — {d.name}
              </option>
            ))}
          </select>

          <select
            className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
            value={filters.course}
            onChange={(e) => setFilters((f) => ({ ...f, course: e.target.value, page: 1 }))}
          >
            <option value="">All Courses</option>
            {courses
              .filter((c) => !filters.department || c.department?._id === filters.department)
              .map((c) => (
                <option key={c._id} value={c._id}>
                  {c.code} — {c.name}
                </option>
              ))}
          </select>

          <select
            className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
            value={filters.semester}
            onChange={(e) => setFilters((f) => ({ ...f, semester: e.target.value, page: 1 }))}
          >
            <option value="">All Semesters</option>
            {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
              <option key={sem} value={sem}>
                Semester {sem}
              </option>
            ))}
          </select>

          <select
            className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
            value={filters.status}
            onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))}
          >
            <option value="">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
            <option value="GRADUATED">Graduated</option>
            <option value="SUSPENDED">Suspended</option>
          </select>

          <select
            className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
            value={filters.sort}
            onChange={(e) => setFilters((f) => ({ ...f, sort: e.target.value, page: 1 }))}
          >
            <option value="createdAt:desc">Newest First</option>
            <option value="createdAt:asc">Oldest First</option>
            <option value="studentId:asc">Student ID (A–Z)</option>
            <option value="semester:desc">Semester (High–Low)</option>
            <option value="semester:asc">Semester (Low–High)</option>
          </select>
        </div>
      </Card>

      {/* Table */}
      <Card className="overflow-hidden">
        {loading ? (
          <LoadingSpinner label="Fetching students..." />
        ) : students.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Users}
              title="No students found"
              description="Try adjusting your search or filter criteria, or enroll a new student."
              action={
                isAdmin && (
                  <Button size="sm" onClick={openCreateModal}>
                    <Plus className="h-4 w-4" />
                    Enroll Student
                  </Button>
                )
              }
            />
          </div>
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student</TableHead>
                  <TableHead>Student ID</TableHead>
                  <TableHead>Department & Course</TableHead>
                  <TableHead>Semester / Batch</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {students.map((stu) => (
                  <TableRow key={stu._id}>
                    <TableCell>
                      <div>
                        <p className="font-semibold text-slate-900">{stu.user?.name}</p>
                        <p className="text-xs text-slate-500">{stu.user?.email}</p>
                      </div>
                    </TableCell>
                    <TableCell>
                      <span className="font-mono text-xs font-semibold text-indigo-700 bg-indigo-50 px-2 py-1 rounded">
                        {stu.studentId}
                      </span>
                    </TableCell>
                    <TableCell>
                      <p className="text-sm font-medium text-slate-800">{stu.course?.name}</p>
                      <p className="text-xs text-slate-500">{stu.department?.name}</p>
                    </TableCell>
                    <TableCell>
                      <p className="text-sm text-slate-800">Semester {stu.semester}</p>
                      <p className="text-xs text-slate-500">{stu.batch}</p>
                    </TableCell>
                    <TableCell>
                      <Badge status={stu.status}>{stu.status}</Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button variant="ghost" size="icon" onClick={() => openDetailModal(stu)} title="View Profile">
                          <Eye className="h-4 w-4 text-slate-600" />
                        </Button>
                        {isAdmin && (
                          <>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleToggleStatus(stu)}
                              title={stu.status === 'ACTIVE' ? 'Deactivate Student' : 'Activate Student'}
                            >
                              <Power className={`h-4 w-4 ${stu.status === 'ACTIVE' ? 'text-amber-600' : 'text-emerald-600'}`} />
                            </Button>
                            <Button variant="ghost" size="icon" onClick={() => openEditModal(stu)} title="Edit">
                              <Pencil className="h-4 w-4 text-indigo-600" />
                            </Button>
                            <Button variant="ghost" size="icon" onClick={() => setDeleteTarget(stu)} title="Delete">
                              <Trash2 className="h-4 w-4 text-rose-600" />
                            </Button>
                          </>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pagination meta={meta} onPageChange={(page) => setFilters((f) => ({ ...f, page }))} />
          </>
        )}
      </Card>

      {/* Create / Edit Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editingStudent ? 'Edit Student Record' : 'Enroll New Student'}</DialogTitle>
            <DialogDescription>
              {editingStudent
                ? 'Update academic enrollment and contact details.'
                : 'Create a student account and assign department and course.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Full Name</Label>
                <Input {...register('name')} placeholder="Aarav Sharma" />
                {errors.name && <p className="text-xs text-rose-600">{errors.name.message}</p>}
              </div>
              <div className="space-y-1.5">
                <Label>Email Address</Label>
                <Input type="email" {...register('email')} placeholder="student@edumanage.edu" />
                {errors.email && <p className="text-xs text-rose-600">{errors.email.message}</p>}
              </div>
              <div className="space-y-1.5">
                <Label>Phone</Label>
                <Input {...register('phone')} placeholder="+1 555 200 1000" />
              </div>
              <div className="space-y-1.5">
                <Label>Student ID (Auto if blank)</Label>
                <Input {...register('studentId')} placeholder="STU20260010" />
              </div>

              <div className="space-y-1.5">
                <Label>Department</Label>
                <select
                  className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                  {...register('department', {
                    onChange: (e) => {
                      const match = courses.find((c) => c.department?._id === e.target.value);
                      setValue('course', match?._id || '');
                    },
                  })}
                >
                  <option value="">Select department</option>
                  {departments.map((d) => (
                    <option key={d._id} value={d._id}>
                      {d.name} ({d.code})
                    </option>
                  ))}
                </select>
                {errors.department && <p className="text-xs text-rose-600">{errors.department.message}</p>}
              </div>

              <div className="space-y-1.5">
                <Label>Course</Label>
                <select
                  className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                  {...register('course')}
                >
                  <option value="">Select course</option>
                  {availableCourses.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.name} ({c.code})
                    </option>
                  ))}
                </select>
                {errors.course && <p className="text-xs text-rose-600">{errors.course.message}</p>}
              </div>

              <div className="space-y-1.5">
                <Label>Semester</Label>
                <Input type="number" min={1} max={12} {...register('semester')} />
              </div>
              <div className="space-y-1.5">
                <Label>Batch</Label>
                <Input {...register('batch')} placeholder="2026-2030" />
              </div>
              <div className="space-y-1.5">
                <Label>Gender</Label>
                <select
                  className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                  {...register('gender')}
                >
                  <option value="MALE">Male</option>
                  <option value="FEMALE">Female</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Status</Label>
                <select
                  className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                  {...register('status')}
                >
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                  <option value="GRADUATED">Graduated</option>
                  <option value="SUSPENDED">Suspended</option>
                </select>
              </div>

              {!editingStudent && (
                <div className="space-y-1.5">
                  <Label>Initial Password</Label>
                  <Input type="password" {...register('password')} />
                </div>
              )}

              <div className="space-y-1.5">
                <Label>Guardian Name</Label>
                <Input {...register('guardianName')} placeholder="Parent / Guardian" />
              </div>
              <div className="space-y-1.5">
                <Label>Guardian Phone</Label>
                <Input {...register('guardianPhone')} placeholder="+1 555 900 1234" />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Address</Label>
                <Input {...register('address')} placeholder="Residential address" />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving...' : editingStudent ? 'Save Changes' : 'Enroll Student'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Student 360 Profile Modal */}
      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Student Academic Profile</DialogTitle>
            <DialogDescription>Enrollment, assigned subjects, attendance, grades, and fees</DialogDescription>
          </DialogHeader>
          {detailLoading || !detailData ? (
            <LoadingSpinner label="Loading profile..." />
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-4 border border-slate-100">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">{detailData.student.user?.name}</h3>
                  <p className="text-xs text-slate-500">
                    {detailData.student.studentId} • {detailData.student.user?.email}
                  </p>
                  <p className="mt-1 text-xs font-medium text-indigo-700">
                    {detailData.student.department?.name} • {detailData.student.course?.name} (Sem {detailData.student.semester})
                  </p>
                  <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-slate-500">
                    {detailData.student.user?.phone && (
                      <span className="flex items-center gap-1">
                        <Phone className="h-3 w-3" /> {detailData.student.user.phone}
                      </span>
                    )}
                    {detailData.student.address && (
                      <span className="flex items-center gap-1">
                        <MapPin className="h-3 w-3" /> {detailData.student.address}
                      </span>
                    )}
                  </div>
                </div>
                <Badge status={detailData.student.status}>{detailData.student.status}</Badge>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-slate-500">Attendance</p>
                  <p className="text-xl font-bold text-slate-900">{detailData.summary.attendancePercentage}%</p>
                  <p className="text-[11px] text-slate-400">
                    {detailData.summary.attendedClasses}/{detailData.summary.totalClasses} classes
                  </p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-slate-500">Avg. Exam Score</p>
                  <p className="text-xl font-bold text-indigo-700">{detailData.summary.averagePercentage}%</p>
                  <p className="text-[11px] text-slate-400">{detailData.summary.totalExams} exams graded</p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-slate-500">Pending Fees</p>
                  <p className="text-xl font-bold text-amber-700">{formatCurrency(detailData.summary.pendingFees)}</p>
                  <p className="text-[11px] text-slate-400">
                    Paid {formatCurrency(detailData.summary.paidFees)}
                  </p>
                </div>
              </div>

              <div>
                <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <BookOpen className="h-3.5 w-3.5" /> Enrolled Semester Subjects
                </h4>
                {!detailData.enrolledSubjects?.length ? (
                  <p className="text-xs text-slate-500">No subjects mapped to this semester yet.</p>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {detailData.enrolledSubjects.map((sub) => (
                      <div key={sub._id} className="rounded-lg border bg-slate-50/50 p-2.5 text-xs">
                        <p className="font-semibold text-slate-800">{sub.code} — {sub.name}</p>
                        <p className="text-slate-500">
                          Faculty: {sub.faculty?.user?.name || 'TBA'} • {sub.credits} Credits
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Recent Examination Results
                </h4>
                {detailData.recentMarks.length === 0 ? (
                  <p className="text-xs text-slate-500">No marks recorded yet.</p>
                ) : (
                  <div className="space-y-2 max-h-40 overflow-y-auto">
                    {detailData.recentMarks.map((m) => (
                      <div key={m._id} className="flex items-center justify-between rounded-lg border p-2.5 text-sm">
                        <div>
                          <p className="font-medium text-slate-800">{m.subject?.name}</p>
                          <p className="text-xs text-slate-500">{m.examination?.title} • {formatDate(m.examination?.date)}</p>
                        </div>
                        <div className="text-right">
                          <span className="font-semibold text-slate-900">
                            {m.marksObtained}/{m.maxMarks}
                          </span>{' '}
                          <Badge status={m.status}>{m.grade}</Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Delete Student Record"
        description={`Are you sure you want to permanently remove ${deleteTarget?.user?.name}? All linked attendance, marks, and fee records will also be deleted.`}
        loading={deleting}
        onConfirm={handleDelete}
      />
    </div>
  );
}
