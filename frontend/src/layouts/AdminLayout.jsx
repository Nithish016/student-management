import React from 'react';
import {
  LayoutDashboard,
  Users,
  UserCheck,
  Building2,
  BookOpen,
  CalendarCheck,
  ClipboardList,
  CreditCard,
  BarChart3,
  Bell,
  Settings,
  CalendarClock,
  FolderKanban,
} from 'lucide-react';
import { DashboardShell } from './DashboardShell';

const adminNavGroups = [
  {
    label: 'Overview',
    items: [
      { label: 'Dashboard', to: '/admin/dashboard', icon: LayoutDashboard },
      { label: 'Reports & Analytics', to: '/admin/reports', icon: BarChart3 },
    ],
  },
  {
    label: 'Directory',
    items: [
      { label: 'Students', to: '/admin/students', icon: Users },
      { label: 'Faculty', to: '/admin/faculty', icon: UserCheck },
      { label: 'Departments', to: '/admin/departments', icon: Building2 },
      { label: 'Courses & Subjects', to: '/admin/courses', icon: BookOpen },
      { label: 'Timetable', to: '/admin/timetable', icon: CalendarClock },
    ],
  },
  {
    label: 'Academics & Finance',
    items: [
      { label: 'Attendance', to: '/admin/attendance', icon: CalendarCheck },
      { label: 'Assignments', to: '/admin/assignments', icon: FolderKanban },
      { label: 'Examinations & Marks', to: '/admin/examinations', icon: ClipboardList },
      { label: 'Fee Management', to: '/admin/fees', icon: CreditCard },
    ],
  },
  {
    label: 'System',
    items: [
      { label: 'Notifications', to: '/admin/notifications', icon: Bell },
      { label: 'Profile & Settings', to: '/admin/settings', icon: Settings },
    ],
  },
];

export function AdminLayout() {
  return (
    <DashboardShell
      navGroups={adminNavGroups}
      portalTitle="Admin Console"
      portalSubtitle="Institution Administration & Control Center"
      basePath="/admin"
    />
  );
}
