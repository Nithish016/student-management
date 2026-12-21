import React from 'react';
import {
  LayoutDashboard,
  CalendarCheck,
  Award,
  CreditCard,
  Bell,
  UserCircle,
  CalendarClock,
  FolderKanban,
  FileText,
} from 'lucide-react';
import { DashboardShell } from './DashboardShell';

const studentNavGroups = [
  {
    label: 'Student Portal',
    items: [
      { label: 'My Dashboard', to: '/student/dashboard', icon: LayoutDashboard },
      { label: 'Class Timetable', to: '/student/timetable', icon: CalendarClock },
      { label: 'Attendance', to: '/student/attendance', icon: CalendarCheck },
      { label: 'Assignments', to: '/student/assignments', icon: FolderKanban },
      { label: 'Marks & Results', to: '/student/marks', icon: Award },
      { label: 'Fees & Payments', to: '/student/fees', icon: CreditCard },
      { label: 'PDF Reports', to: '/student/reports', icon: FileText },
    ],
  },
  {
    label: 'Communication & Account',
    items: [
      { label: 'Notifications', to: '/student/notifications', icon: Bell },
      { label: 'Profile & Settings', to: '/student/settings', icon: UserCircle },
    ],
  },
];

export function StudentLayout() {
  return (
    <DashboardShell
      navGroups={studentNavGroups}
      portalTitle="Student Portal"
      portalSubtitle="Academic Progress, Attendance & Fee Portal"
      basePath="/student"
    />
  );
}
