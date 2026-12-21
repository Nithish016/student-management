import React, { useEffect, useState, useCallback } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus, Search, Pencil, Trash2, Building2 } from 'lucide-react';
import { useToast } from '@/context/ToastContext';
import { departmentApi, facultyApi } from '@/services/edumanageApi';
import { PageHeader } from '@/components/common/PageHeader';
import { Pagination } from '@/components/common/Pagination';
import { EmptyState } from '@/components/common/EmptyState';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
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
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';

const deptSchema = z.object({
  name: z.string().min(2, 'Department name is required'),
  code: z.string().min(2, 'Code is required').max(15),
  description: z.string().optional(),
  hod: z.string().optional(),
  establishedYear: z.coerce.number().min(1900).max(2100),
  status: z.enum(['ACTIVE', 'INACTIVE']),
});

export function DepartmentsPage() {
  const { toast } = useToast();
  const [departments, setDepartments] = useState([]);
  const [meta, setMeta] = useState(null);
  const [facultyList, setFacultyList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({ resolver: zodResolver(deptSchema) });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [deptRes, facRes] = await Promise.all([
        departmentApi.list({ page, limit: 9, search: search || undefined, status: statusFilter || undefined }),
        facultyApi.list({ all: 'true' }),
      ]);
      setDepartments(deptRes.data || []);
      setMeta(deptRes.meta);
      setFacultyList(facRes.data || []);
    } catch (err) {
      toast.error('Failed to load departments', err.message);
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    reset({ name: '', code: '', description: '', hod: '', establishedYear: 2026, status: 'ACTIVE' });
    setModalOpen(true);
  };

  const openEdit = (dept) => {
    setEditing(dept);
    reset({
      name: dept.name,
      code: dept.code,
      description: dept.description || '',
      hod: dept.hod?._id || '',
      establishedYear: dept.establishedYear || 2020,
      status: dept.status,
    });
    setModalOpen(true);
  };

  const onSubmit = async (values) => {
    setSaving(true);
    try {
      const payload = { ...values, hod: values.hod || null };
      if (editing) {
        await departmentApi.update(editing._id, payload);
        toast.success('Department updated', `${values.name} updated successfully.`);
      } else {
        await departmentApi.create(payload);
        toast.success('Department created', `${values.name} added.`);
      }
      setModalOpen(false);
      loadData();
    } catch (err) {
      toast.error('Failed to save department', err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await departmentApi.remove(deleteTarget._id);
      toast.success('Department deleted');
      setDeleteTarget(null);
      loadData();
    } catch (err) {
      toast.error('Cannot delete department', err.message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Departments"
        description="Manage academic departments, Heads of Department (HOD), and departmental capacity."
        actions={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            New Department
          </Button>
        }
      />

      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-2 max-w-xl">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Search departments by name or code..."
              className="pl-9"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <select
            className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </select>
        </div>
      </Card>

      {loading ? (
        <LoadingSpinner label="Loading departments..." />
      ) : departments.length === 0 ? (
        <EmptyState icon={Building2} title="No departments found" description="Create an academic department to organize courses and faculty." />
      ) : (
        <>
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {departments.map((dept) => (
              <Card key={dept._id} className="flex flex-col justify-between hover:shadow-md transition-all">
                <CardContent className="p-5 space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="inline-block rounded bg-indigo-50 px-2 py-0.5 font-mono text-xs font-bold text-indigo-700">
                        {dept.code}
                      </span>
                      <h3 className="mt-1.5 text-base font-bold text-slate-900">{dept.name}</h3>
                    </div>
                    <Badge status={dept.status}>{dept.status}</Badge>
                  </div>

                  <p className="text-xs text-slate-500 line-clamp-2 min-h-[32px]">
                    {dept.description || 'No description provided.'}
                  </p>

                  <div className="rounded-lg bg-slate-50 p-3 text-xs">
                    <span className="text-slate-500">Head of Department: </span>
                    <span className="font-semibold text-slate-800">
                      {dept.hod?.user?.name || 'Not Assigned'}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 text-center">
                    <div>
                      <p className="text-lg font-bold text-slate-900">{dept.courseCount ?? 0}</p>
                      <p className="text-[11px] text-slate-500">Courses</p>
                    </div>
                    <div>
                      <p className="text-lg font-bold text-slate-900">{dept.facultyCount ?? 0}</p>
                      <p className="text-[11px] text-slate-500">Faculty</p>
                    </div>
                    <div>
                      <p className="text-lg font-bold text-indigo-700">{dept.studentCount ?? 0}</p>
                      <p className="text-[11px] text-slate-500">Students</p>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
                    <Button variant="outline" size="sm" onClick={() => openEdit(dept)}>
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </Button>
                    <Button variant="ghost" size="sm" className="text-rose-600 hover:bg-rose-50" onClick={() => setDeleteTarget(dept)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
          <Card className="overflow-hidden">
            <Pagination meta={meta} onPageChange={setPage} />
          </Card>
        </>
      )}

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit Department' : 'Create Department'}</DialogTitle>
            <DialogDescription>Configure department details and assign an HOD.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Department Name</Label>
                <Input {...register('name')} placeholder="Computer Science" />
                {errors.name && <p className="text-xs text-rose-600">{errors.name.message}</p>}
              </div>
              <div className="space-y-1.5">
                <Label>Department Code</Label>
                <Input {...register('code')} placeholder="CSE" />
                {errors.code && <p className="text-xs text-rose-600">{errors.code.message}</p>}
              </div>
              <div className="space-y-1.5">
                <Label>Head of Department</Label>
                <select className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm" {...register('hod')}>
                  <option value="">None assigned</option>
                  {facultyList.map((f) => (
                    <option key={f._id} value={f._id}>
                      {f.user?.name} ({f.employeeId})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Established Year</Label>
                <Input type="number" {...register('establishedYear')} />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Status</Label>
                <select className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm" {...register('status')}>
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                </select>
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Description</Label>
                <Textarea {...register('description')} placeholder="Department academic focus..." />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save Department'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Delete Department"
        description={`Delete ${deleteTarget?.name}? Departments with linked courses, faculty, or students cannot be deleted.`}
        loading={deleting}
        onConfirm={handleDelete}
      />
    </div>
  );
}
