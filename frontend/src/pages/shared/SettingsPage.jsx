import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Shield, User, KeyRound } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { authApi } from '@/services/edumanageApi';
import { PageHeader } from '@/components/common/PageHeader';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';

const profileSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  phone: z.string().optional(),
});

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z.string().min(6, 'New password must be at least 6 characters'),
    confirmPassword: z.string().min(6, 'Please confirm your password'),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export function SettingsPage() {
  const { user, profile, refreshProfile } = useAuth();
  const { toast } = useToast();
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [prefs, setPrefs] = useState(
    user?.notificationPreferences || {
      emailAlerts: true,
      examAlerts: true,
      feeAlerts: true,
      attendanceAlerts: true,
    }
  );

  const profileForm = useForm({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: user?.name || '', phone: user?.phone || '' },
  });

  const passwordForm = useForm({
    resolver: zodResolver(passwordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  const onSaveProfile = async (values) => {
    setSavingProfile(true);
    try {
      await authApi.updateProfile({ ...values, notificationPreferences: prefs });
      await refreshProfile();
      toast.success('Profile updated', 'Your account settings have been saved.');
    } catch (err) {
      toast.error('Update failed', err.message);
    } finally {
      setSavingProfile(false);
    }
  };

  const onChangePassword = async (values) => {
    setSavingPassword(true);
    try {
      await authApi.changePassword({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
      toast.success('Password changed', 'Your security credentials have been updated.');
      passwordForm.reset();
    } catch (err) {
      toast.error('Password change failed', err.message);
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Profile & Settings"
        description="Manage your personal information, institutional details, and security preferences."
      />

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Institutional Summary */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-indigo-600" />
              Institutional Profile
            </CardTitle>
            <CardDescription>Verified EduManage identity</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="rounded-lg bg-slate-50 p-4 border border-slate-100 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Account Role</span>
                <Badge>{user?.role}</Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Email</span>
                <span className="font-medium text-slate-900">{user?.email}</span>
              </div>
              {profile?.studentId && (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Student ID</span>
                    <span className="font-mono font-semibold text-indigo-700">{profile.studentId}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Program</span>
                    <span className="font-medium">{profile.course?.code} • Sem {profile.semester}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Batch</span>
                    <span className="font-medium">{profile.batch}</span>
                  </div>
                </>
              )}
              {profile?.employeeId && (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Employee ID</span>
                    <span className="font-mono font-semibold text-indigo-700">{profile.employeeId}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Department</span>
                    <span className="font-medium">{profile.department?.name}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Designation</span>
                    <span className="font-medium">{profile.designation}</span>
                  </div>
                </>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Personal Details */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <User className="h-4 w-4 text-indigo-600" />
              Personal Information
            </CardTitle>
            <CardDescription>Update contact details and alert preferences</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={profileForm.handleSubmit(onSaveProfile)} className="space-y-4">
              <div className="space-y-1.5">
                <Label>Full Name</Label>
                <Input {...profileForm.register('name')} />
                {profileForm.formState.errors.name && (
                  <p className="text-xs text-rose-600">{profileForm.formState.errors.name.message}</p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label>Phone Number</Label>
                <Input {...profileForm.register('phone')} placeholder="+1 (555) 000-0000" />
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-100">
                <Label>Notification Preferences</Label>
                {[
                  { key: 'examAlerts', label: 'Exam & Grade Publications' },
                  { key: 'attendanceAlerts', label: 'Attendance Updates' },
                  { key: 'feeAlerts', label: 'Fee Invoices & Receipts' },
                ].map((item) => (
                  <label key={item.key} className="flex items-center justify-between text-sm text-slate-700 cursor-pointer">
                    <span>{item.label}</span>
                    <input
                      type="checkbox"
                      checked={!!prefs[item.key]}
                      onChange={(e) => setPrefs((p) => ({ ...p, [item.key]: e.target.checked }))}
                      className="h-4 w-4 accent-indigo-600"
                    />
                  </label>
                ))}
              </div>

              <Button type="submit" className="w-full" disabled={savingProfile}>
                {savingProfile ? 'Saving...' : 'Save Profile Changes'}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Security / Change Password */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-indigo-600" />
              Security & Password
            </CardTitle>
            <CardDescription>Keep your institutional account secure</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={passwordForm.handleSubmit(onChangePassword)} className="space-y-4">
              <div className="space-y-1.5">
                <Label>Current Password</Label>
                <Input type="password" {...passwordForm.register('currentPassword')} />
                {passwordForm.formState.errors.currentPassword && (
                  <p className="text-xs text-rose-600">{passwordForm.formState.errors.currentPassword.message}</p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label>New Password</Label>
                <Input type="password" {...passwordForm.register('newPassword')} />
                {passwordForm.formState.errors.newPassword && (
                  <p className="text-xs text-rose-600">{passwordForm.formState.errors.newPassword.message}</p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label>Confirm New Password</Label>
                <Input type="password" {...passwordForm.register('confirmPassword')} />
                {passwordForm.formState.errors.confirmPassword && (
                  <p className="text-xs text-rose-600">{passwordForm.formState.errors.confirmPassword.message}</p>
                )}
              </div>
              <Button type="submit" variant="navy" className="w-full" disabled={savingPassword}>
                {savingPassword ? 'Updating...' : 'Update Password'}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
