import React, { useEffect, useState, useCallback } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus, Search, Pencil, Trash2, BookOpen } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { courseApi, subjectApi, departmentApi, facultyApi } from '@/services/edumanageApi';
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
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';

const courseSchema = z.object({
  name: z.string().min(2, 'Course name is required'),
  code: z.string().min(2, 'Code is required'),
  department: z.string().min(1, 'Department is required'),
  durationYears: z.coerce.number().min(1).max(6),
  totalSemesters: z.coerce.number().min(1).max(12),
  credits: z.coerce.number().min(1),
  description: z.string().optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']),
});

const subjectSchema = z.object({
  name: z.string().min(2, 'Subject name is required'),
  code: z.string().min(2, 'Code is required'),
  department: z.string().min(1, 'Department is required'),
  course: z.string().min(1, 'Course is required'),
  semester: z.coerce.number().min(1).max(12),
  credits: z.coerce.number().min(1).max(10),
  faculty: z.string().optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']),
});

export function CoursesSubjectsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const isAdmin = user?.role === 'ADMIN';

  const [activeTab, setActiveTab] = useState(isAdmin ? 'courses' : 'subjects');
  const [departments, setDepartments] = useState([]);
  const [allCourses, setAllCourses] = useState([]);
  const [facultyList, setFacultyList] = useState([]);

  const [courses, setCourses] = useState([]);
  const [coursesMeta, setCoursesMeta] = useState(null);
  const [courseFilters, setCourseFilters] = useState({ page: 1, search: '', department: '' });

  const [subjects, setSubjects] = useState([]);
  const [subjectsMeta, setSubjectsMeta] = useState(null);
  const [subjectFilters, setSubjectFilters] = useState({ page: 1, search: '', course: '', semester: '' });

  const [loading, setLoading] = useState(true);
  const [courseModal, setCourseModal] = useState(false);
  const [editingCourse, setEditingCourse] = useState(null);
  const [subjectModal, setSubjectModal] = useState(false);
  const [editingSubject, setEditingSubject] = useState(null);
  const [deleteInfo, setDeleteInfo] = useState(null);
  const [saving, setSaving] = useState(false);

  const courseForm = useForm({ resolver: zodResolver(courseSchema) });
  const subjectForm = useForm({ resolver: zodResolver(subjectSchema) });

  const loadLookups = useCallback(async () => {
    try {
      const [deptRes, allCoursesRes, facRes] = await Promise.all([
        departmentApi.list({ all: 'true' }),
        courseApi.list({ all: 'true' }),
        facultyApi.list({ all: 'true' }),
      ]);
      setDepartments(deptRes.data || []);
      setAllCourses(allCoursesRes.data || []);
      setFacultyList(facRes.data || []);
    } catch {
      // silent
    }
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, sRes] = await Promise.all([
        courseApi.list({
          page: courseFilters.page,
          limit: 10,
          search: courseFilters.search || undefined,
          department: courseFilters.department || undefined,
        }),
        subjectApi.list({
          page: subjectFilters.page,
          limit: 10,
          search: subjectFilters.search || undefined,
          course: subjectFilters.course || undefined,
          semester: subjectFilters.semester || undefined,
          mine: !isAdmin ? 'true' : undefined,
        }),
      ]);
      setCourses(cRes.data || []);
      setCoursesMeta(cRes.meta);
      setSubjects(sRes.data || []);
      setSubjectsMeta(sRes.meta);
    } catch (err) {
      toast.error('Failed to load curriculum data', err.message);
    } finally {
      setLoading(false);
    }
  }, [courseFilters, subjectFilters, isAdmin, toast]);

  useEffect(() => {
    loadLookups();
  }, [loadLookups]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCourseCreate = () => {
    setEditingCourse(null);
    courseForm.reset({
      name: '',
      code: '',
      department: departments[0]?._id || '',
      durationYears: 4,
      totalSemesters: 8,
      credits: 160,
      description: '',
      status: 'ACTIVE',
    });
    setCourseModal(true);
  };

  const openCourseEdit = (c) => {
    setEditingCourse(c);
    courseForm.reset({
      name: c.name,
      code: c.code,
      department: c.department?._id || '',
      durationYears: c.durationYears,
      totalSemesters: c.totalSemesters,
      credits: c.credits,
      description: c.description || '',
      status: c.status,
    });
    setCourseModal(true);
  };

  const openSubjectCreate = () => {
    setEditingSubject(null);
    const defaultDept = departments[0]?._id || '';
    const defaultCourse = allCourses.find((c) => c.department?._id === defaultDept)?._id || allCourses[0]?._id || '';
    subjectForm.reset({
      name: '',
      code: '',
      department: defaultDept,
      course: defaultCourse,
      semester: 1,
      credits: 4,
      faculty: '',
      status: 'ACTIVE',
    });
    setSubjectModal(true);
  };

  const openSubjectEdit = (s) => {
    setEditingSubject(s);
    subjectForm.reset({
      name: s.name,
      code: s.code,
      department: s.department?._id || '',
      course: s.course?._id || '',
      semester: s.semester,
      credits: s.credits,
      faculty: s.faculty?._id || '',
      status: s.status,
    });
    setSubjectModal(true);
  };

  const submitCourse = async (values) => {
    setSaving(true);
    try {
      if (editingCourse) {
        await courseApi.update(editingCourse._id, values);
        toast.success('Course updated');
      } else {
        await courseApi.create(values);
        toast.success('Course created');
      }
      setCourseModal(false);
      loadLookups();
      loadData();
    } catch (err) {
      toast.error('Save failed', err.message);
    } finally {
      setSaving(false);
    }
  };

  const submitSubject = async (values) => {
    setSaving(true);
    try {
      const payload = { ...values, faculty: values.faculty || null };
      if (editingSubject) {
        await subjectApi.update(editingSubject._id, payload);
        toast.success('Subject updated');
      } else {
        await subjectApi.create(payload);
        toast.success('Subject created');
      }
      setSubjectModal(false);
      loadData();
    } catch (err) {
      toast.error('Save failed', err.message);
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteInfo) return;
    setSaving(true);
    try {
      if (deleteInfo.type === 'course') {
        await courseApi.remove(deleteInfo.item._id);
      } else {
        await subjectApi.remove(deleteInfo.item._id);
      }
      toast.success('Deleted successfully');
      setDeleteInfo(null);
      loadLookups();
      loadData();
    } catch (err) {
      toast.error('Delete failed', err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={isAdmin ? 'Courses & Subjects' : 'My Teaching Subjects & Courses'}
        description={
          isAdmin
            ? 'Configure degree programs, semesters, credits, and assign faculty to subjects.'
            : 'Review subjects assigned to your teaching schedule and program curriculum.'
        }
        actions={
          isAdmin && (
            <>
              <Button variant="outline" onClick={openCourseCreate}>
                <Plus className="h-4 w-4" />
                Add Course
              </Button>
              <Button onClick={openSubjectCreate}>
                <Plus className="h-4 w-4" />
                Add Subject
              </Button>
            </>
          )
        }
      />

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="courses">Degree Courses</TabsTrigger>
          <TabsTrigger value="subjects">{isAdmin ? 'All Subjects' : 'Assigned Subjects'}</TabsTrigger>
        </TabsList>

        <TabsContent value="courses" className="space-y-4">
          <Card className="p-4">
            <div className="grid gap-3 sm:grid-cols-2 max-w-2xl">
              <div className="relative">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  placeholder="Search courses..."
                  className="pl-9"
                  value={courseFilters.search}
                  onChange={(e) => setCourseFilters((f) => ({ ...f, search: e.target.value, page: 1 }))}
                />
              </div>
              <select
                className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                value={courseFilters.department}
                onChange={(e) => setCourseFilters((f) => ({ ...f, department: e.target.value, page: 1 }))}
              >
                <option value="">All Departments</option>
                {departments.map((d) => (
                  <option key={d._id} value={d._id}>{d.name}</option>
                ))}
              </select>
            </div>
          </Card>

          <Card className="overflow-hidden">
            {loading ? (
              <LoadingSpinner />
            ) : courses.length === 0 ? (
              <div className="p-6">
                <EmptyState icon={BookOpen} title="No courses found" />
              </div>
            ) : (
              <>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Course</TableHead>
                      <TableHead>Code</TableHead>
                      <TableHead>Department</TableHead>
                      <TableHead>Duration / Credits</TableHead>
                      <TableHead>Students / Subjects</TableHead>
                      <TableHead>Status</TableHead>
                      {isAdmin && <TableHead className="text-right">Actions</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {courses.map((c) => (
                      <TableRow key={c._id}>
                        <TableCell className="font-semibold text-slate-900">{c.name}</TableCell>
                        <TableCell>
                          <span className="font-mono text-xs font-semibold text-indigo-700 bg-indigo-50 px-2 py-1 rounded">
                            {c.code}
                          </span>
                        </TableCell>
                        <TableCell className="text-sm text-slate-600">{c.department?.name}</TableCell>
                        <TableCell className="text-sm text-slate-600">
                          {c.durationYears} yrs ({c.totalSemesters} sems) • {c.credits} cr
                        </TableCell>
                        <TableCell className="text-sm text-slate-600">
                          {c.studentCount ?? 0} students • {c.subjectCount ?? 0} subjects
                        </TableCell>
                        <TableCell>
                          <Badge status={c.status}>{c.status}</Badge>
                        </TableCell>
                        {isAdmin && (
                          <TableCell className="text-right">
                            <Button variant="ghost" size="icon" onClick={() => openCourseEdit(c)}>
                              <Pencil className="h-4 w-4 text-indigo-600" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => setDeleteInfo({ type: 'course', item: c })}
                            >
                              <Trash2 className="h-4 w-4 text-rose-600" />
                            </Button>
                          </TableCell>
                        )}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <Pagination meta={coursesMeta} onPageChange={(page) => setCourseFilters((f) => ({ ...f, page }))} />
              </>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="subjects" className="space-y-4">
          <Card className="p-4">
            <div className="grid gap-3 sm:grid-cols-3 max-w-3xl">
              <div className="relative">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  placeholder="Search subjects..."
                  className="pl-9"
                  value={subjectFilters.search}
                  onChange={(e) => setSubjectFilters((f) => ({ ...f, search: e.target.value, page: 1 }))}
                />
              </div>
              <select
                className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                value={subjectFilters.course}
                onChange={(e) => setSubjectFilters((f) => ({ ...f, course: e.target.value, page: 1 }))}
              >
                <option value="">All Courses</option>
                {allCourses.map((c) => (
                  <option key={c._id} value={c._id}>{c.name} ({c.code})</option>
                ))}
              </select>
              <select
                className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                value={subjectFilters.semester}
                onChange={(e) => setSubjectFilters((f) => ({ ...f, semester: e.target.value, page: 1 }))}
              >
                <option value="">All Semesters</option>
                {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
                  <option key={sem} value={sem}>Semester {sem}</option>
                ))}
              </select>
            </div>
          </Card>

          <Card className="overflow-hidden">
            {loading ? (
              <LoadingSpinner />
            ) : subjects.length === 0 ? (
              <div className="p-6">
                <EmptyState icon={BookOpen} title="No subjects found" />
              </div>
            ) : (
              <>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Subject</TableHead>
                      <TableHead>Code</TableHead>
                      <TableHead>Course & Sem</TableHead>
                      <TableHead>Assigned Faculty</TableHead>
                      <TableHead>Credits</TableHead>
                      {isAdmin && <TableHead className="text-right">Actions</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {subjects.map((s) => (
                      <TableRow key={s._id}>
                        <TableCell className="font-semibold text-slate-900">{s.name}</TableCell>
                        <TableCell>
                          <span className="font-mono text-xs font-semibold text-indigo-700 bg-indigo-50 px-2 py-1 rounded">
                            {s.code}
                          </span>
                        </TableCell>
                        <TableCell>
                          <p className="text-sm text-slate-800">{s.course?.name}</p>
                          <p className="text-xs text-slate-500">Semester {s.semester}</p>
                        </TableCell>
                        <TableCell className="text-sm text-slate-700">
                          {s.faculty?.user?.name || <span className="text-slate-400">Unassigned</span>}
                        </TableCell>
                        <TableCell className="text-sm text-slate-700">{s.credits}</TableCell>
                        {isAdmin && (
                          <TableCell className="text-right">
                            <Button variant="ghost" size="icon" onClick={() => openSubjectEdit(s)}>
                              <Pencil className="h-4 w-4 text-indigo-600" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => setDeleteInfo({ type: 'subject', item: s })}
                            >
                              <Trash2 className="h-4 w-4 text-rose-600" />
                            </Button>
                          </TableCell>
                        )}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <Pagination meta={subjectsMeta} onPageChange={(page) => setSubjectFilters((f) => ({ ...f, page }))} />
              </>
            )}
          </Card>
        </TabsContent>
      </Tabs>

      {/* Course Modal */}
      <Dialog open={courseModal} onOpenChange={setCourseModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingCourse ? 'Edit Course' : 'Create Course'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={courseForm.handleSubmit(submitCourse)} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Course Name</Label>
                <Input {...courseForm.register('name')} placeholder="B.Tech Computer Science" />
              </div>
              <div className="space-y-1.5">
                <Label>Code</Label>
                <Input {...courseForm.register('code')} placeholder="BTCSE" />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Department</Label>
                <select className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm" {...courseForm.register('department')}>
                  {departments.map((d) => (
                    <option key={d._id} value={d._id}>{d.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Duration (Years)</Label>
                <Input type="number" {...courseForm.register('durationYears')} />
              </div>
              <div className="space-y-1.5">
                <Label>Total Semesters</Label>
                <Input type="number" {...courseForm.register('totalSemesters')} />
              </div>
              <div className="space-y-1.5">
                <Label>Credits</Label>
                <Input type="number" {...courseForm.register('credits')} />
              </div>
              <div className="space-y-1.5">
                <Label>Status</Label>
                <select className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm" {...courseForm.register('status')}>
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                </select>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCourseModal(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save Course'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Subject Modal */}
      <Dialog open={subjectModal} onOpenChange={setSubjectModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingSubject ? 'Edit Subject' : 'Create Subject'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={subjectForm.handleSubmit(submitSubject)} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Subject Name</Label>
                <Input {...subjectForm.register('name')} placeholder="Algorithms" />
              </div>
              <div className="space-y-1.5">
                <Label>Code</Label>
                <Input {...subjectForm.register('code')} placeholder="CS305" />
              </div>
              <div className="space-y-1.5">
                <Label>Department</Label>
                <select className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm" {...subjectForm.register('department')}>
                  {departments.map((d) => (
                    <option key={d._id} value={d._id}>{d.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Course</Label>
                <select className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm" {...subjectForm.register('course')}>
                  {allCourses.map((c) => (
                    <option key={c._id} value={c._id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Semester</Label>
                <Input type="number" min={1} max={12} {...subjectForm.register('semester')} />
              </div>
              <div className="space-y-1.5">
                <Label>Credits</Label>
                <Input type="number" min={1} max={10} {...subjectForm.register('credits')} />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Assign Faculty</Label>
                <select className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm" {...subjectForm.register('faculty')}>
                  <option value="">Unassigned</option>
                  {facultyList.map((f) => (
                    <option key={f._id} value={f._id}>{f.user?.name} ({f.employeeId})</option>
                  ))}
                </select>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setSubjectModal(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save Subject'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteInfo}
        onOpenChange={(o) => !o && setDeleteInfo(null)}
        title={`Delete ${deleteInfo?.type === 'course' ? 'Course' : 'Subject'}`}
        description={`Are you sure you want to delete ${deleteInfo?.item?.name}?`}
        loading={saving}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
