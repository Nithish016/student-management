import React, { useEffect, useState, useCallback } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus, Search, Eye, Pencil, Trash2, UserCheck, BookOpen, MapPin, Mail, Phone, Power } from 'lucide-react';
import { useToast } from '@/context/ToastContext';
import { useDebounce } from '@/hooks/useDebounce';
import { facultyApi, departmentApi, subjectApi } from '@/services/edumanageApi';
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

const facultySchema = z.object({
  name: z.string().min(2, 'Full name is required'),
  email: z.string().email('Valid email is required'),
  phone: z.string().optional(),
  password: z.string().optional(),
  employeeId: z.string().optional(),
  department: z.string().min(1, 'Department is required'),
  designation: z.string().min(2, 'Designation is required'),
  qualification: z.string().optional(),
  specialization: z.string().optional(),
  officeLocation: z.string().optional(),
  salary: z.coerce.number().min(0).optional(),
  status: z.enum(['ACTIVE', 'ON_LEAVE', 'INACTIVE']),
});

export function FacultyPage() {
  const { toast } = useToast();
  const [facultyList, setFacultyList] = useState([]);
  const [meta, setMeta] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [allSubjects, setAllSubjects] = useState([]);
  const [loading, setLoading] = useState(true);

  const [filters, setFilters] = useState({
    page: 1,
    limit: 10,
    search: '',
    department: '',
    status: '',
    sort: 'createdAt:desc',
  });
  const debouncedSearch = useDebounce(filters.search, 300);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [selectedSubjectIds, setSelectedSubjectIds] = useState([]);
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
    formState: { errors },
  } = useForm({ resolver: zodResolver(facultySchema) });

  const loadLookups = useCallback(async () => {
    try {
      const [deptRes, subRes] = await Promise.all([
        departmentApi.list({ all: 'true' }),
        subjectApi.list({ all: 'true' }),
      ]);
      setDepartments(deptRes.data || []);
      setAllSubjects(subRes.data || []);
    } catch {
      // handled gracefully
    }
  }, []);

  const loadFaculty = useCallback(async () => {
    setLoading(true);
    try {
      const [sortBy, sortOrder] = filters.sort.split(':');
      const params = { page: filters.page, limit: filters.limit, sortBy, sortOrder };
      if (debouncedSearch) params.search = debouncedSearch;
      if (filters.department) params.department = filters.department;
      if (filters.status) params.status = filters.status;
      const facRes = await facultyApi.list(params);
      setFacultyList(facRes.data || []);
      setMeta(facRes.meta);
    } catch (err) {
      toast.error('Failed to load faculty', err.message);
    } finally {
      setLoading(false);
    }
  }, [filters.page, filters.limit, filters.department, filters.status, filters.sort, debouncedSearch, toast]);

  useEffect(() => {
    loadLookups();
  }, [loadLookups]);

  useEffect(() => {
    loadFaculty();
  }, [loadFaculty]);

  const openCreate = () => {
    setEditing(null);
    setSelectedSubjectIds([]);
    reset({
      name: '',
      email: '',
      phone: '',
      password: 'Password@123',
      employeeId: '',
      department: departments[0]?._id || '',
      designation: 'Assistant Professor',
      qualification: '',
      specialization: '',
      officeLocation: '',
      salary: 75000,
      status: 'ACTIVE',
    });
    setModalOpen(true);
  };

  const openEdit = (fac) => {
    setEditing(fac);
    setSelectedSubjectIds((fac.assignedSubjects || []).map((s) => s._id));
    reset({
      name: fac.user?.name || '',
      email: fac.user?.email || '',
      phone: fac.user?.phone || '',
      employeeId: fac.employeeId || '',
      department: fac.department?._id || '',
      designation: fac.designation || '',
      qualification: fac.qualification || '',
      specialization: fac.specialization || '',
      officeLocation: fac.officeLocation || '',
      salary: fac.salary || 0,
      status: fac.status || 'ACTIVE',
    });
    setModalOpen(true);
  };

  const openDetailModal = async (fac) => {
    setDetailOpen(true);
    setDetailLoading(true);
    try {
      const res = await facultyApi.get(fac._id);
      setDetailData(res.data);
    } catch (err) {
      toast.error('Could not load faculty profile', err.message);
      setDetailOpen(false);
    } finally {
      setDetailLoading(false);
    }
  };

  const toggleSubjectSelection = (subjectId) => {
    setSelectedSubjectIds((prev) =>
      prev.includes(subjectId) ? prev.filter((id) => id !== subjectId) : [...prev, subjectId]
    );
  };

  const onSubmit = async (values) => {
    setSaving(true);
    try {
      const payload = { ...values, assignedSubjects: selectedSubjectIds };
      if (!payload.employeeId) delete payload.employeeId;
      if (editing) {
        delete payload.password;
        await facultyApi.update(editing._id, payload);
        toast.success('Faculty updated', `${values.name}'s profile and subject assignments were updated.`);
      } else {
        await facultyApi.create(payload);
        toast.success('Faculty added', `${values.name} has been added.`);
      }
      setModalOpen(false);
      loadLookups();
      loadFaculty();
    } catch (err) {
      toast.error('Failed to save faculty', err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (fac) => {
    try {
      const res = await facultyApi.toggleStatus(fac._id);
      toast.success(res.message);
      loadFaculty();
    } catch (err) {
      toast.error('Status update failed', err.message);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await facultyApi.remove(deleteTarget._id);
      toast.success('Faculty removed', 'Faculty account deleted and unassigned from subjects.');
      setDeleteTarget(null);
      loadLookups();
      loadFaculty();
    } catch (err) {
      toast.error('Delete failed', err.message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Faculty Management"
        description="Manage professors, unique employee IDs, department allocation, and course/subject assignments."
        actions={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Add Faculty
          </Button>
        }
      />

      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Search name, ID, designation, specialization..."
              className="pl-9"
              value={filters.search}
              onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value, page: 1 }))}
            />
          </div>
          <select
            className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
            value={filters.department}
            onChange={(e) => setFilters((f) => ({ ...f, department: e.target.value, page: 1 }))}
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
            value={filters.status}
            onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))}
          >
            <option value="">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="ON_LEAVE">On Leave</option>
            <option value="INACTIVE">Inactive</option>
          </select>
          <select
            className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
            value={filters.sort}
            onChange={(e) => setFilters((f) => ({ ...f, sort: e.target.value, page: 1 }))}
          >
            <option value="createdAt:desc">Newest First</option>
            <option value="employeeId:asc">Employee ID (A–Z)</option>
            <option value="designation:asc">Designation (A–Z)</option>
            <option value="salary:desc">Salary (High–Low)</option>
          </select>
        </div>
      </Card>

      <Card className="overflow-hidden">
        {loading ? (
          <LoadingSpinner label="Loading faculty directory..." />
        ) : facultyList.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={UserCheck}
              title="No faculty found"
              description="Add faculty members to assign subjects and track attendance."
            />
          </div>
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Faculty Member</TableHead>
                  <TableHead>Employee ID</TableHead>
                  <TableHead>Department & Designation</TableHead>
                  <TableHead>Assigned Subjects</TableHead>
                  <TableHead>Compensation</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {facultyList.map((fac) => (
                  <TableRow key={fac._id}>
                    <TableCell>
                      <p className="font-semibold text-slate-900">{fac.user?.name}</p>
                      <p className="text-xs text-slate-500">{fac.user?.email}</p>
                    </TableCell>
                    <TableCell>
                      <span className="font-mono text-xs font-semibold text-indigo-700 bg-indigo-50 px-2 py-1 rounded">
                        {fac.employeeId}
                      </span>
                    </TableCell>
                    <TableCell>
                      <p className="text-sm font-medium text-slate-800">{fac.designation}</p>
                      <p className="text-xs text-slate-500">{fac.department?.name}</p>
                    </TableCell>
                    <TableCell>
                      {fac.assignedSubjects?.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {fac.assignedSubjects.map((s) => (
                            <Badge key={s._id} variant="secondary">
                              {s.code}
                            </Badge>
                          ))}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">Unassigned</span>
                      )}
                    </TableCell>
                    <TableCell className="text-sm font-medium text-slate-700">
                      {formatCurrency(fac.salary)}
                    </TableCell>
                    <TableCell>
                      <Badge status={fac.status}>{fac.status}</Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button variant="ghost" size="icon" onClick={() => openDetailModal(fac)} title="View Profile">
                          <Eye className="h-4 w-4 text-slate-600" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleToggleStatus(fac)}
                          title={fac.status === 'ACTIVE' ? 'Deactivate Account' : 'Activate Account'}
                        >
                          <Power className={`h-4 w-4 ${fac.status === 'ACTIVE' ? 'text-amber-600' : 'text-emerald-600'}`} />
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => openEdit(fac)} title="Edit">
                          <Pencil className="h-4 w-4 text-indigo-600" />
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => setDeleteTarget(fac)} title="Delete">
                          <Trash2 className="h-4 w-4 text-rose-600" />
                        </Button>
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
            <DialogTitle>{editing ? 'Edit Faculty Member' : 'Add Faculty Member'}</DialogTitle>
            <DialogDescription>
              Configure faculty credentials, department allocation, and subject assignments.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Full Name</Label>
                <Input {...register('name')} placeholder="Dr. Sarah Connor" />
                {errors.name && <p className="text-xs text-rose-600">{errors.name.message}</p>}
              </div>
              <div className="space-y-1.5">
                <Label>Email</Label>
                <Input type="email" {...register('email')} placeholder="sarah@edumanage.edu" />
                {errors.email && <p className="text-xs text-rose-600">{errors.email.message}</p>}
              </div>
              <div className="space-y-1.5">
                <Label>Phone</Label>
                <Input {...register('phone')} />
              </div>
              <div className="space-y-1.5">
                <Label>Employee ID (Auto if blank)</Label>
                <Input {...register('employeeId')} placeholder="FAC20260005" />
              </div>
              <div className="space-y-1.5">
                <Label>Department</Label>
                <select
                  className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                  {...register('department')}
                >
                  <option value="">Select department</option>
                  {departments.map((d) => (
                    <option key={d._id} value={d._id}>
                      {d.name}
                    </option>
                  ))}
                </select>
                {errors.department && <p className="text-xs text-rose-600">{errors.department.message}</p>}
              </div>
              <div className="space-y-1.5">
                <Label>Designation</Label>
                <Input {...register('designation')} placeholder="Professor" />
                {errors.designation && <p className="text-xs text-rose-600">{errors.designation.message}</p>}
              </div>
              <div className="space-y-1.5">
                <Label>Qualification</Label>
                <Input {...register('qualification')} placeholder="Ph.D. Computer Science" />
              </div>
              <div className="space-y-1.5">
                <Label>Specialization</Label>
                <Input {...register('specialization')} placeholder="Distributed Systems" />
              </div>
              <div className="space-y-1.5">
                <Label>Office Location</Label>
                <Input {...register('officeLocation')} placeholder="Block A - 304" />
              </div>
              <div className="space-y-1.5">
                <Label>Annual Salary (USD)</Label>
                <Input type="number" {...register('salary')} />
              </div>
              <div className="space-y-1.5">
                <Label>Status</Label>
                <select
                  className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                  {...register('status')}
                >
                  <option value="ACTIVE">Active</option>
                  <option value="ON_LEAVE">On Leave</option>
                  <option value="INACTIVE">Inactive</option>
                </select>
              </div>
              {!editing && (
                <div className="space-y-1.5">
                  <Label>Initial Password</Label>
                  <Input type="password" {...register('password')} />
                </div>
              )}
            </div>

            {/* Subject Assignment */}
            <div className="space-y-2 border-t border-slate-100 pt-3">
              <Label>Assign Courses & Subjects ({selectedSubjectIds.length} selected)</Label>
              <div className="grid max-h-36 gap-2 overflow-y-auto rounded-lg border border-slate-200 p-3 sm:grid-cols-2">
                {allSubjects.map((sub) => (
                  <label
                    key={sub._id}
                    className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer hover:text-indigo-700"
                  >
                    <input
                      type="checkbox"
                      checked={selectedSubjectIds.includes(sub._id)}
                      onChange={() => toggleSubjectSelection(sub._id)}
                      className="mt-0.5 h-3.5 w-3.5 accent-indigo-600"
                    />
                    <span>
                      <span className="font-semibold">{sub.code}</span> — {sub.name}{' '}
                      <span className="text-slate-400">({sub.course?.code})</span>
                    </span>
                  </label>
                ))}
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving...' : editing ? 'Update Faculty' : 'Create Faculty'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Faculty Profile Modal */}
      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Faculty Profile</DialogTitle>
            <DialogDescription>Academic credentials, department allocation, and teaching load</DialogDescription>
          </DialogHeader>
          {detailLoading || !detailData ? (
            <LoadingSpinner label="Loading faculty profile..." />
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-4 border border-slate-100">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">{detailData.user?.name}</h3>
                  <p className="text-xs text-slate-500">
                    {detailData.employeeId} • {detailData.designation} • {detailData.department?.name}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-600">
                    <span className="flex items-center gap-1">
                      <Mail className="h-3.5 w-3.5" /> {detailData.user?.email}
                    </span>
                    {detailData.user?.phone && (
                      <span className="flex items-center gap-1">
                        <Phone className="h-3.5 w-3.5" /> {detailData.user.phone}
                      </span>
                    )}
                    {detailData.officeLocation && (
                      <span className="flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" /> {detailData.officeLocation}
                      </span>
                    )}
                  </div>
                </div>
                <Badge status={detailData.status}>{detailData.status}</Badge>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-slate-500">Assigned Subjects</p>
                  <p className="text-xl font-bold text-indigo-700">{detailData.assignedSubjects?.length || 0}</p>
                  <p className="text-[11px] text-slate-400">Active courses</p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-slate-500">Students Taught</p>
                  <p className="text-xl font-bold text-slate-900">{detailData.assignedStudentsCount ?? 0}</p>
                  <p className="text-[11px] text-slate-400">Enrolled across courses</p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-slate-500">Annual Salary</p>
                  <p className="text-xl font-bold text-slate-900">{formatCurrency(detailData.salary)}</p>
                  <p className="text-[11px] text-slate-400">Joined {formatDate(detailData.joiningDate)}</p>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 rounded-lg border p-3 text-xs">
                <div>
                  <span className="text-slate-500">Qualification: </span>
                  <span className="font-medium text-slate-900">{detailData.qualification || '—'}</span>
                </div>
                <div>
                  <span className="text-slate-500">Specialization: </span>
                  <span className="font-medium text-slate-900">{detailData.specialization || '—'}</span>
                </div>
              </div>

              <div>
                <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <BookOpen className="h-3.5 w-3.5" /> Assigned Courses & Subjects
                </h4>
                {!detailData.assignedSubjects?.length ? (
                  <p className="text-xs text-slate-500">No subjects currently assigned.</p>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {detailData.assignedSubjects.map((s) => (
                      <div key={s._id} className="rounded-lg border bg-slate-50/50 p-2.5 text-xs">
                        <p className="font-semibold text-slate-800">{s.code} — {s.name}</p>
                        <p className="text-slate-500">
                          {s.course?.name} • Sem {s.semester} • {s.credits} Credits
                        </p>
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
        title="Remove Faculty Member"
        description={`Delete ${deleteTarget?.user?.name}? Their assigned subjects will become unassigned.`}
        loading={deleting}
        onConfirm={handleDelete}
      />
    </div>
  );
}
