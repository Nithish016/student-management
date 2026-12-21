import React, { useEffect, useState, useCallback } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Plus,
  Search,
  CreditCard,
  DollarSign,
  Receipt,
  Trash2,
  Download,
  Printer,
  Layers,
  Users,
  Info,
  Send,
  Pencil,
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
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { feeApi, studentApi, departmentApi, courseApi } from '@/services/edumanageApi';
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
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { exportToCsv, formatCurrency, formatDate } from '@/utils/formatters';

const STATUS_COLORS = {
  PAID: '#10b981',
  PARTIAL: '#f59e0b',
  PENDING: '#64748b',
  OVERDUE: '#ef4444',
};

const createFeeSchema = z.object({
  student: z.string().min(1, 'Student is required'),
  semester: z.coerce.number().min(1).max(12),
  academicYear: z.string().default('2026-2027'),
  feeType: z.enum(['TUITION', 'HOSTEL', 'EXAM', 'LIBRARY', 'LAB', 'TRANSPORT', 'OTHER']),
  amount: z.coerce.number().positive('Amount must be greater than 0'),
  dueDate: z.string().min(1, 'Due date is required'),
  description: z.string().optional(),
});

const structureSchema = z.object({
  title: z.string().min(2, 'Title is required'),
  department: z.string().min(1, 'Department is required'),
  course: z.string().min(1, 'Course is required'),
  semester: z.coerce.number().min(1).max(12),
  academicYear: z.string().default('2026-2027'),
  feeType: z.enum(['TUITION', 'HOSTEL', 'EXAM', 'LIBRARY', 'LAB', 'TRANSPORT', 'OTHER']),
  amount: z.coerce.number().positive('Amount must be greater than 0'),
  dueDate: z.string().min(1, 'Due date is required'),
  description: z.string().optional(),
});

export function FeesPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const isAdmin = user?.role === 'ADMIN';

  const [fees, setFees] = useState([]);
  const [meta, setMeta] = useState(null);
  const [structures, setStructures] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [students, setStudents] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ page: 1, search: '', status: '', feeType: '' });

  const [createModal, setCreateModal] = useState(false);
  const [structureModal, setStructureModal] = useState(false);
  const [editingStructure, setEditingStructure] = useState(null);
  const [payTarget, setPayTarget] = useState(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('BANK_TRANSFER');
  const [payTxId, setPayTxId] = useState('');
  const [payRemarks, setPayRemarks] = useState('');
  const [historyTarget, setHistoryTarget] = useState(null);
  const [receiptData, setReceiptData] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const feeForm = useForm({ resolver: zodResolver(createFeeSchema) });
  const structForm = useForm({ resolver: zodResolver(structureSchema) });
  const structDept = structForm.watch('department');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page: filters.page, limit: 10 };
      if (filters.search) params.search = filters.search;
      if (filters.status) params.status = filters.status;
      if (filters.feeType) params.feeType = filters.feeType;

      const [feeRes, structRes, analyticsRes] = await Promise.all([
        feeApi.list(params),
        feeApi.structures(),
        isAdmin ? feeApi.analytics() : Promise.resolve({ data: null }),
      ]);
      setFees(feeRes.data || []);
      setMeta(feeRes.meta);
      setStructures(structRes.data || []);
      setAnalytics(analyticsRes.data);
    } catch (err) {
      toast.error('Failed to load fee records', err.message);
    } finally {
      setLoading(false);
    }
  }, [filters, isAdmin, toast]);

  useEffect(() => {
    loadData();
    if (isAdmin) {
      Promise.all([
        studentApi.list({ all: 'true' }),
        departmentApi.list({ all: 'true' }),
        courseApi.list({ all: 'true' }),
      ])
        .then(([stuRes, deptRes, crsRes]) => {
          setStudents(stuRes.data || []);
          setDepartments(deptRes.data || []);
          setCourses(crsRes.data || []);
        })
        .catch(() => {});
    }
  }, [loadData, isAdmin]);

  const openCreateModal = () => {
    feeForm.reset({
      student: students[0]?._id || '',
      semester: 3,
      academicYear: '2026-2027',
      feeType: 'TUITION',
      amount: 4500,
      dueDate: new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0],
      description: '',
    });
    setCreateModal(true);
  };

  const openStructureModal = () => {
    setEditingStructure(null);
    const defaultDept = departments[0]?._id || '';
    const defaultCourse = courses.find((c) => c.department?._id === defaultDept)?._id || courses[0]?._id || '';
    structForm.reset({
      title: '',
      department: defaultDept,
      course: defaultCourse,
      semester: 3,
      academicYear: '2026-2027',
      feeType: 'TUITION',
      amount: 4500,
      dueDate: new Date(Date.now() + 20 * 86400000).toISOString().split('T')[0],
      description: '',
    });
    setStructureModal(true);
  };

  const openEditStructureModal = (st) => {
    setEditingStructure(st);
    structForm.reset({
      title: st.title,
      department: st.department?._id || '',
      course: st.course?._id || '',
      semester: st.semester,
      academicYear: st.academicYear || '2026-2027',
      feeType: st.feeType,
      amount: st.amount,
      dueDate: st.dueDate ? new Date(st.dueDate).toISOString().split('T')[0] : '',
      description: st.description || '',
    });
    setStructureModal(true);
  };

  const onCreateFee = async (values) => {
    setSubmitting(true);
    try {
      await feeApi.create(values);
      toast.success('Invoice created', 'Student has been notified.');
      setCreateModal(false);
      loadData();
    } catch (err) {
      toast.error('Failed to create invoice', err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const onCreateStructure = async (values) => {
    setSubmitting(true);
    try {
      if (editingStructure) {
        await feeApi.updateStructure(editingStructure._id, values);
        toast.success('Fee structure updated');
      } else {
        await feeApi.createStructure(values);
        toast.success('Fee structure created');
      }
      setStructureModal(false);
      loadData();
    } catch (err) {
      toast.error('Failed to save fee structure', err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleApplyStructure = async (structure) => {
    try {
      const res = await feeApi.applyStructure(structure._id);
      toast.success('Invoices generated', res.message);
      loadData();
    } catch (err) {
      toast.error('Could not generate invoices', err.message);
    }
  };

  const handleDeleteStructure = async (id) => {
    try {
      await feeApi.removeStructure(id);
      toast.success('Fee structure removed');
      loadData();
    } catch (err) {
      toast.error('Delete failed', err.message);
    }
  };

  const openPayModal = (fee) => {
    const remaining = (fee.amount - fee.paidAmount).toFixed(2);
    setPayTarget(fee);
    setPayAmount(remaining);
    setPayMethod('BANK_TRANSFER');
    setPayTxId('');
    setPayRemarks('');
  };

  const submitPayment = async (e) => {
    e.preventDefault();
    if (!payTarget) return;
    setSubmitting(true);
    try {
      await feeApi.pay(payTarget._id, {
        amount: Number(payAmount),
        method: payMethod,
        transactionId: payTxId,
        remarks: payRemarks,
      });
      toast.success('Payment entry recorded', `Recorded ${formatCurrency(payAmount)} in accounting ledger.`);
      setPayTarget(null);
      loadData();
    } catch (err) {
      toast.error('Could not record payment', err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const openReceipt = async (feeId, paymentId) => {
    try {
      const res = await feeApi.receipt(feeId, paymentId);
      setReceiptData({ ...res.data, feeId, paymentId });
    } catch (err) {
      toast.error('Failed to load receipt', err.message);
    }
  };

  const downloadPdfReceipt = async () => {
    if (!receiptData?.feeId || !receiptData?.paymentId) return;
    try {
      const blob = await feeApi.downloadReceiptPdf(receiptData.feeId, receiptData.paymentId);
      const url = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${receiptData.receiptNumber || 'receipt'}.pdf`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error('PDF download failed', err.message);
    }
  };

  const downloadReceiptFile = () => {
    if (!receiptData) return;
    const text = [
      '====================================================',
      '               EDUMANAGE OFFICIAL RECEIPT           ',
      '====================================================',
      `Receipt Number : ${receiptData.receiptNumber}`,
      `Invoice Number : ${receiptData.invoiceNumber}`,
      `Academic Year  : ${receiptData.academicYear} (Semester ${receiptData.semester})`,
      `Fee Category   : ${receiptData.feeType}`,
      '----------------------------------------------------',
      `Student ID     : ${receiptData.student.studentId}`,
      `Student Name   : ${receiptData.student.name}`,
      `Course         : ${receiptData.student.course}`,
      '----------------------------------------------------',
      `Amount Paid    : ${formatCurrency(receiptData.payment.amount)}`,
      `Payment Method : ${receiptData.payment.method}`,
      `Reference ID   : ${receiptData.payment.transactionId}`,
      `Payment Date   : ${formatDate(receiptData.payment.paymentDate)}`,
      `Recorded Source: ${receiptData.payment.verificationSource}`,
      `Recorded By    : ${receiptData.payment.recordedBy}`,
      '----------------------------------------------------',
      `Invoice Total  : ${formatCurrency(receiptData.invoiceTotal)}`,
      `Total Paid     : ${formatCurrency(receiptData.invoicePaidTotal)}`,
      `Balance Due    : ${formatCurrency(receiptData.invoiceRemainingBalance)}`,
      `Invoice Status : ${receiptData.invoiceStatus}`,
      '====================================================',
    ].join('\n');

    const blob = new Blob([text], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${receiptData.receiptNumber}.txt`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const printReceipt = () => {
    if (!receiptData) return;
    const win = window.open('', '_blank', 'width=720,height=700');
    if (!win) return;
    win.document.write(`
      <html>
        <head><title>Receipt ${receiptData.receiptNumber}</title>
        <style>
          body { font-family: Inter, Arial, sans-serif; padding: 32px; color: #0f172a; }
          .box { max-width: 600px; margin: 0 auto; border: 1px solid #cbd5e1; border-radius: 12px; padding: 28px; }
          h1 { margin: 0 0 4px; font-size: 20px; color: #1e3a8a; }
          .muted { color: #64748b; font-size: 12px; }
          table { width: 100%; border-collapse: collapse; margin-top: 16px; font-size: 13px; }
          td { padding: 8px 0; border-bottom: 1px solid #f1f5f9; }
          td:last-child { text-align: right; font-weight: 600; }
        </style></head>
        <body>
          <div class="box">
            <h1>EduManage — Fee Payment Receipt</h1>
            <div class="muted">Receipt #${receiptData.receiptNumber} • Invoice #${receiptData.invoiceNumber}</div>
            <table>
              <tr><td>Student</td><td>${receiptData.student.name} (${receiptData.student.studentId})</td></tr>
              <tr><td>Program</td><td>${receiptData.student.course} • Sem ${receiptData.semester}</td></tr>
              <tr><td>Fee Category</td><td>${receiptData.feeType} (${receiptData.academicYear})</td></tr>
              <tr><td>Payment Date</td><td>${formatDate(receiptData.payment.paymentDate)}</td></tr>
              <tr><td>Payment Method</td><td>${receiptData.payment.method}</td></tr>
              <tr><td>Reference ID</td><td>${receiptData.payment.transactionId}</td></tr>
              <tr><td>Recorded By</td><td>${receiptData.payment.recordedBy} (${receiptData.payment.verificationSource})</td></tr>
              <tr><td><strong>Amount Paid</strong></td><td><strong>${formatCurrency(receiptData.payment.amount)}</strong></td></tr>
              <tr><td>Remaining Balance</td><td>${formatCurrency(receiptData.invoiceRemainingBalance)}</td></tr>
            </table>
          </div>
          <script>window.print();</script>
        </body>
      </html>
    `);
    win.document.close();
  };

  const deleteFee = async (id) => {
    try {
      await feeApi.remove(id);
      toast.success('Fee invoice deleted');
      loadData();
    } catch (err) {
      toast.error('Delete failed', err.message);
    }
  };

  const summary = meta?.summary || { totalAmount: 0, totalPaid: 0, totalPending: 0 };

  return (
    <div className="space-y-6">
      <PageHeader
        title={isAdmin ? 'Fee Management & Financial Reports' : 'Fees, Invoices & Receipts'}
        description={
          isAdmin
            ? 'Define fee structures, manage student-wise invoices, record verified payments, and download receipts/reports.'
            : 'Review applicable fee structures, paid and pending balances, payment history, and official receipts.'
        }
        actions={
          isAdmin ? (
            <>
              <Button
                variant="outline"
                size="sm"
                disabled={fees.length === 0}
                onClick={() =>
                  exportToCsv(
                    'fee-invoices',
                    fees.map((f) => ({
                      invoiceNumber: f.invoiceNumber,
                      studentId: f.student?.studentId,
                      studentName: f.student?.user?.name,
                      feeType: f.feeType,
                      semester: f.semester,
                      amount: f.amount,
                      paidAmount: f.paidAmount,
                      pendingAmount: Math.max(0, f.amount - f.paidAmount),
                      status: f.status,
                      dueDate: formatDate(f.dueDate),
                    }))
                  )
                }
              >
                <Download className="h-4 w-4" />
                Export Invoices CSV
              </Button>
              <Button variant="outline" size="sm" onClick={openStructureModal}>
                <Layers className="h-4 w-4" />
                New Fee Structure
              </Button>
              <Button size="sm" onClick={openCreateModal}>
                <Plus className="h-4 w-4" />
                Create Invoice
              </Button>
            </>
          ) : null
        }
      />

      {/* Summary KPIs */}
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard title="Total Billed" value={formatCurrency(summary.totalAmount)} icon={Receipt} accent="indigo" />
        <StatCard title="Total Paid" value={formatCurrency(summary.totalPaid)} icon={DollarSign} accent="emerald" />
        <StatCard title="Pending Balance" value={formatCurrency(summary.totalPending)} icon={CreditCard} accent="amber" />
      </div>

      {/* Honest Payment Gateway Notice for Students */}
      {!isAdmin && summary.totalPending > 0 && (
        <div className="flex items-start gap-3 rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 text-sm text-indigo-950">
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-indigo-700" />
          <div>
            <p className="font-semibold">Payment Processing Notice</p>
            <p className="mt-0.5 text-xs text-indigo-800">
              Online card/UPI gateway checkout is not connected in this environment. Please submit fee payments through
              the Accounts Office with your bank/UPI reference; once verified and recorded by an administrator, your
              official receipt will appear below.
            </p>
          </div>
        </div>
      )}

      <Tabs defaultValue="invoices">
        <TabsList>
          <TabsTrigger value="invoices">Fee Invoices</TabsTrigger>
          <TabsTrigger value="structures">Fee Structures ({structures.length})</TabsTrigger>
          {isAdmin && <TabsTrigger value="ledger">Student-Wise Ledger</TabsTrigger>}
          {isAdmin && <TabsTrigger value="analytics">Fee Analytics</TabsTrigger>}
        </TabsList>

        {/* Tab 1: Invoices */}
        <TabsContent value="invoices" className="space-y-4">
          <Card className="p-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="relative">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  placeholder="Search invoice # or student..."
                  className="pl-9"
                  value={filters.search}
                  onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value, page: 1 }))}
                />
              </div>
              <select
                className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                value={filters.status}
                onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))}
              >
                <option value="">All Statuses</option>
                <option value="PENDING">Pending</option>
                <option value="PARTIAL">Partial</option>
                <option value="PAID">Paid</option>
                <option value="OVERDUE">Overdue</option>
              </select>
              <select
                className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                value={filters.feeType}
                onChange={(e) => setFilters((f) => ({ ...f, feeType: e.target.value, page: 1 }))}
              >
                <option value="">All Categories</option>
                <option value="TUITION">Tuition</option>
                <option value="HOSTEL">Hostel</option>
                <option value="LAB">Lab</option>
                <option value="EXAM">Exam</option>
                <option value="LIBRARY">Library</option>
              </select>
              <Button variant="outline" onClick={() => setFilters({ page: 1, search: '', status: '', feeType: '' })}>
                Reset Filters
              </Button>
            </div>
          </Card>

          <Card className="overflow-hidden">
            {loading ? (
              <LoadingSpinner />
            ) : fees.length === 0 ? (
              <div className="p-6"><EmptyState icon={CreditCard} title="No fee invoices found" /></div>
            ) : (
              <>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Invoice</TableHead>
                      {isAdmin && <TableHead>Student</TableHead>}
                      <TableHead>Category / Sem</TableHead>
                      <TableHead>Billed / Paid / Pending</TableHead>
                      <TableHead>Due Date</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {fees.map((f) => {
                      const balance = Math.max(0, f.amount - f.paidAmount);
                      return (
                        <TableRow key={f._id}>
                          <TableCell>
                            <span className="font-mono text-xs font-semibold text-indigo-700 bg-indigo-50 px-2 py-1 rounded">
                              {f.invoiceNumber}
                            </span>
                          </TableCell>
                          {isAdmin && (
                            <TableCell>
                              <p className="font-medium text-slate-900">{f.student?.user?.name}</p>
                              <p className="text-xs text-slate-500">{f.student?.studentId}</p>
                            </TableCell>
                          )}
                          <TableCell>
                            <p className="text-sm font-medium text-slate-800">{f.feeType}</p>
                            <p className="text-xs text-slate-500">Sem {f.semester} • {f.academicYear}</p>
                          </TableCell>
                          <TableCell>
                            <p className="font-semibold text-slate-900">{formatCurrency(f.amount)}</p>
                            <p className="text-xs text-emerald-700">Paid: {formatCurrency(f.paidAmount)}</p>
                            {balance > 0 && (
                              <p className="text-xs text-amber-700">Due: {formatCurrency(balance)}</p>
                            )}
                          </TableCell>
                          <TableCell className="text-sm text-slate-600">{formatDate(f.dueDate)}</TableCell>
                          <TableCell><Badge status={f.status}>{f.status}</Badge></TableCell>
                          <TableCell className="text-right space-x-1">
                            {isAdmin && balance > 0 && (
                              <Button size="sm" onClick={() => openPayModal(f)}>
                                Record Payment
                              </Button>
                            )}
                            <Button variant="outline" size="sm" onClick={() => setHistoryTarget(f)}>
                              Receipts ({f.payments?.length || 0})
                            </Button>
                            {isAdmin && (
                              <Button variant="ghost" size="icon" onClick={() => deleteFee(f._id)}>
                                <Trash2 className="h-4 w-4 text-rose-600" />
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
                <Pagination meta={meta} onPageChange={(page) => setFilters((f) => ({ ...f, page }))} />
              </>
            )}
          </Card>
        </TabsContent>

        {/* Tab 2: Fee Structures */}
        <TabsContent value="structures" className="space-y-4">
          <Card className="overflow-hidden">
            {structures.length === 0 ? (
              <div className="p-6"><EmptyState icon={Layers} title="No fee structures defined" /></div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Structure Title</TableHead>
                    <TableHead>Course & Semester</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Due Date</TableHead>
                    {isAdmin && <TableHead className="text-right">Actions</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {structures.map((st) => (
                    <TableRow key={st._id}>
                      <TableCell>
                        <p className="font-semibold text-slate-900">{st.title}</p>
                        <p className="text-xs text-slate-500">{st.academicYear}</p>
                      </TableCell>
                      <TableCell>
                        <p className="text-sm text-slate-800">{st.course?.name}</p>
                        <p className="text-xs text-slate-500">Semester {st.semester}</p>
                      </TableCell>
                      <TableCell><Badge variant="secondary">{st.feeType}</Badge></TableCell>
                      <TableCell className="font-semibold text-slate-900">{formatCurrency(st.amount)}</TableCell>
                      <TableCell className="text-sm text-slate-600">{formatDate(st.dueDate)}</TableCell>
                      {isAdmin && (
                        <TableCell className="text-right space-x-1">
                          <Button variant="outline" size="sm" onClick={() => handleApplyStructure(st)}>
                            <Send className="h-3.5 w-3.5" />
                            Generate Invoices
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => openEditStructureModal(st)} title="Edit Structure">
                            <Pencil className="h-4 w-4 text-indigo-600" />
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => handleDeleteStructure(st._id)} title="Delete Structure">
                            <Trash2 className="h-4 w-4 text-rose-600" />
                          </Button>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>
        </TabsContent>

        {/* Tab 3: Student-Wise Ledger (Admin) */}
        {isAdmin && (
          <TabsContent value="ledger" className="space-y-4">
            <Card className="overflow-hidden">
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-indigo-600" />
                    Student-Wise Fee Records
                  </CardTitle>
                  <CardDescription>Aggregated billed, paid, and pending amounts per student</CardDescription>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!analytics?.studentLedger?.length}
                  onClick={() => exportToCsv('student-fee-ledger', analytics.studentLedger)}
                >
                  <Download className="h-4 w-4" />
                  Export Ledger CSV
                </Button>
              </CardHeader>
              {!analytics?.studentLedger?.length ? (
                <div className="p-6"><EmptyState icon={Users} title="No student ledger entries" /></div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Student ID</TableHead>
                      <TableHead>Student Name</TableHead>
                      <TableHead>Course & Sem</TableHead>
                      <TableHead>Invoices</TableHead>
                      <TableHead>Total Billed</TableHead>
                      <TableHead>Total Paid</TableHead>
                      <TableHead>Pending</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {analytics.studentLedger.map((row) => (
                      <TableRow key={row.studentId}>
                        <TableCell className="font-mono text-xs font-semibold text-indigo-700">{row.studentId}</TableCell>
                        <TableCell>
                          <p className="font-medium text-slate-900">{row.name}</p>
                          <p className="text-xs text-slate-500">{row.email}</p>
                        </TableCell>
                        <TableCell className="text-sm">{row.courseCode} • Sem {row.semester}</TableCell>
                        <TableCell>{row.invoiceCount}</TableCell>
                        <TableCell className="font-medium">{formatCurrency(row.totalBilled)}</TableCell>
                        <TableCell className="font-medium text-emerald-700">{formatCurrency(row.totalPaid)}</TableCell>
                        <TableCell>
                          <Badge status={row.pendingAmount === 0 ? 'PAID' : 'PARTIAL'}>
                            {formatCurrency(row.pendingAmount)}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </Card>
          </TabsContent>
        )}

        {/* Tab 4: Fee Analytics (Admin) */}
        {isAdmin && (
          <TabsContent value="analytics" className="space-y-6">
            {analytics && (
              <div className="grid gap-6 lg:grid-cols-2">
                <Card>
                  <CardHeader>
                    <CardTitle>Collection by Fee Type</CardTitle>
                    <CardDescription>Billed vs collected vs pending across fee categories</CardDescription>
                  </CardHeader>
                  <CardContent className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analytics.byType}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                        <XAxis dataKey="feeType" tick={{ fill: '#64748b', fontSize: 12 }} />
                        <YAxis tick={{ fill: '#64748b', fontSize: 12 }} />
                        <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#e2e8f0', fontSize: 12 }} />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                        <Bar dataKey="collected" name="Collected ($)" stackId="a" fill="#10b981" />
                        <Bar dataKey="pending" name="Pending ($)" stackId="a" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Invoice Status Distribution</CardTitle>
                    <CardDescription>Breakdown of invoices across payment statuses</CardDescription>
                  </CardHeader>
                  <CardContent className="h-72 flex flex-col justify-between">
                    <div className="h-52">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={analytics.byStatus}
                            dataKey="count"
                            nameKey="status"
                            cx="50%"
                            cy="50%"
                            innerRadius={45}
                            outerRadius={75}
                            paddingAngle={3}
                          >
                            {analytics.byStatus.map((entry) => (
                              <Cell key={entry.status} fill={STATUS_COLORS[entry.status] || '#64748b'} />
                            ))}
                          </Pie>
                          <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#e2e8f0', fontSize: 12 }} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-2">
                      {analytics.byStatus.map((st) => (
                        <div key={st.status} className="flex items-center justify-between text-xs px-1">
                          <span className="flex items-center gap-1.5 text-slate-600">
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: STATUS_COLORS[st.status] || '#64748b' }}
                            />
                            {st.status} ({st.count})
                          </span>
                          <span className="font-semibold">{formatCurrency(st.amount)}</span>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}
          </TabsContent>
        )}
      </Tabs>

      {/* Create Single Invoice Modal */}
      <Dialog open={createModal} onOpenChange={setCreateModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Issue Fee Invoice</DialogTitle>
            <DialogDescription>Generate a fee invoice for an individual student.</DialogDescription>
          </DialogHeader>
          <form onSubmit={feeForm.handleSubmit(onCreateFee)} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Student</Label>
              <select className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm" {...feeForm.register('student')}>
                {students.map((s) => (
                  <option key={s._id} value={s._id}>{s.user?.name} ({s.studentId})</option>
                ))}
              </select>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Fee Type</Label>
                <select className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm" {...feeForm.register('feeType')}>
                  <option value="TUITION">Tuition</option>
                  <option value="HOSTEL">Hostel</option>
                  <option value="LAB">Lab</option>
                  <option value="EXAM">Exam</option>
                  <option value="LIBRARY">Library</option>
                  <option value="TRANSPORT">Transport</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Amount (USD)</Label>
                <Input type="number" step="0.01" {...feeForm.register('amount')} />
              </div>
              <div className="space-y-1.5">
                <Label>Semester</Label>
                <Input type="number" min={1} max={12} {...feeForm.register('semester')} />
              </div>
              <div className="space-y-1.5">
                <Label>Due Date</Label>
                <Input type="date" {...feeForm.register('dueDate')} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Input {...feeForm.register('description')} placeholder="Semester 3 Tuition Fee" />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateModal(false)}>Cancel</Button>
              <Button type="submit" disabled={submitting}>{submitting ? 'Creating...' : 'Create Invoice'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Create Fee Structure Modal */}
      <Dialog open={structureModal} onOpenChange={setStructureModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingStructure ? 'Edit Fee Structure' : 'Create Fee Structure'}</DialogTitle>
            <DialogDescription>Define a reusable fee template for a course and semester.</DialogDescription>
          </DialogHeader>
          <form onSubmit={structForm.handleSubmit(onCreateStructure)} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Title</Label>
              <Input {...structForm.register('title')} placeholder="B.Tech CSE — Semester 4 Tuition" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Department</Label>
                <select
                  className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                  {...structForm.register('department', {
                    onChange: (e) => {
                      const match = courses.find((c) => c.department?._id === e.target.value);
                      structForm.setValue('course', match?._id || '');
                    },
                  })}
                >
                  {departments.map((d) => (
                    <option key={d._id} value={d._id}>{d.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Course</Label>
                <select className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm" {...structForm.register('course')}>
                  {courses
                    .filter((c) => !structDept || c.department?._id === structDept)
                    .map((c) => (
                      <option key={c._id} value={c._id}>{c.name}</option>
                    ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Fee Type</Label>
                <select className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm" {...structForm.register('feeType')}>
                  <option value="TUITION">Tuition</option>
                  <option value="HOSTEL">Hostel</option>
                  <option value="LAB">Lab</option>
                  <option value="EXAM">Exam</option>
                  <option value="LIBRARY">Library</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Amount (USD)</Label>
                <Input type="number" step="0.01" {...structForm.register('amount')} />
              </div>
              <div className="space-y-1.5">
                <Label>Semester</Label>
                <Input type="number" min={1} max={12} {...structForm.register('semester')} />
              </div>
              <div className="space-y-1.5">
                <Label>Due Date</Label>
                <Input type="date" {...structForm.register('dueDate')} />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setStructureModal(false)}>Cancel</Button>
              <Button type="submit" disabled={submitting}>{submitting ? 'Saving...' : 'Save Fee Structure'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Record Verified Manual Payment Modal (Admin Only) */}
      <Dialog open={!!payTarget} onOpenChange={(o) => !o && setPayTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record Verified Payment</DialogTitle>
            <DialogDescription>
              Invoice {payTarget?.invoiceNumber} • Remaining Balance:{' '}
              {formatCurrency((payTarget?.amount || 0) - (payTarget?.paidAmount || 0))}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitPayment} className="space-y-4">
            <div className="rounded-lg bg-slate-50 border p-3 text-xs text-slate-600">
              Only record payments after verifying bank transfer, POS card slip, UPI receipt, or cash voucher.
            </div>
            <div className="space-y-1.5">
              <Label>Payment Amount (USD)</Label>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                max={(payTarget?.amount || 0) - (payTarget?.paidAmount || 0)}
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Payment Method</Label>
              <select
                className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value)}
              >
                <option value="BANK_TRANSFER">Bank Transfer / NEFT</option>
                <option value="UPI">UPI Transfer</option>
                <option value="CARD">POS Terminal Card</option>
                <option value="CHEQUE">Bank Cheque</option>
                <option value="CASH">Cash Voucher</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Bank / Receipt Reference ID</Label>
              <Input
                value={payTxId}
                onChange={(e) => setPayTxId(e.target.value)}
                placeholder="e.g. NEFT-88412031"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Remarks</Label>
              <Input
                value={payRemarks}
                onChange={(e) => setPayRemarks(e.target.value)}
                placeholder="Accounts verification note"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setPayTarget(null)}>Cancel</Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Recording...' : 'Record Payment Entry'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Payment History Modal */}
      <Dialog open={!!historyTarget} onOpenChange={(o) => !o && setHistoryTarget(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Payment History — {historyTarget?.invoiceNumber}</DialogTitle>
            <DialogDescription>
              {historyTarget?.description || historyTarget?.feeType}
            </DialogDescription>
          </DialogHeader>
          {historyTarget?.payments?.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">No payments recorded for this invoice yet.</p>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto">
              {historyTarget?.payments?.map((p) => (
                <div key={p._id} className="flex items-center justify-between rounded-lg border p-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {formatCurrency(p.amount)}{' '}
                      <span className="font-mono text-xs text-indigo-700">{p.receiptNumber}</span>
                    </p>
                    <p className="text-xs text-slate-500">
                      {formatDate(p.paymentDate)} • {p.method} • Ref: {p.transactionId}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Recorded by {p.recordedBy?.name || 'Accounts'} ({p.verificationSource || 'MANUAL_ADMIN_ENTRY'})
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => openReceipt(historyTarget._id, p._id)}
                  >
                    <Receipt className="h-3.5 w-3.5" />
                    Receipt
                  </Button>
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Official Receipt Modal */}
      <Dialog open={!!receiptData} onOpenChange={(o) => !o && setReceiptData(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Official Fee Receipt</DialogTitle>
            <DialogDescription>
              Receipt {receiptData?.receiptNumber} • Invoice {receiptData?.invoiceNumber}
            </DialogDescription>
          </DialogHeader>
          {receiptData && (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 text-sm space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-500">Student</span>
                  <span className="font-semibold text-slate-900">
                    {receiptData.student.name} ({receiptData.student.studentId})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Program</span>
                  <span className="font-medium">{receiptData.student.course} • Sem {receiptData.semester}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Fee Type</span>
                  <span className="font-medium">{receiptData.feeType} ({receiptData.academicYear})</span>
                </div>
                <div className="border-t border-slate-200 my-2 pt-2 flex justify-between">
                  <span className="text-slate-500">Amount Paid</span>
                  <span className="text-base font-bold text-emerald-700">
                    {formatCurrency(receiptData.payment.amount)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Method / Reference</span>
                  <span className="font-medium">
                    {receiptData.payment.method} • {receiptData.payment.transactionId}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Payment Date</span>
                  <span className="font-medium">{formatDate(receiptData.payment.paymentDate)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Verification Source</span>
                  <span className="text-xs font-mono text-slate-700">{receiptData.payment.verificationSource}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Recorded By</span>
                  <span className="font-medium">{receiptData.payment.recordedBy}</span>
                </div>
                <div className="border-t border-slate-200 my-2 pt-2 flex justify-between">
                  <span className="text-slate-500">Remaining Invoice Balance</span>
                  <span className="font-semibold text-slate-900">
                    {formatCurrency(receiptData.invoiceRemainingBalance)}
                  </span>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={downloadReceiptFile}>
                  <Download className="h-4 w-4" />
                  Text Receipt
                </Button>
                <Button variant="outline" onClick={downloadPdfReceipt}>
                  <Download className="h-4 w-4" />
                  Download PDF
                </Button>
                <Button onClick={printReceipt}>
                  <Printer className="h-4 w-4" />
                  Print
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
