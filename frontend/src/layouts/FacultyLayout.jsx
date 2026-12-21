import React from 'react';
import {
  LayoutDashboard,
  Users,
  CalendarCheck,
  ClipboardList,
  BookOpen,
  BarChart3,
  Bell,
  Settings,
  CalendarClock,
  FolderKanban,
} from 'lucide-react';
import { DashboardShell } from './DashboardShell';

const facultyNavGroups = [
  {
    label: 'Workspace',
    items: [
      { label: 'Faculty Dashboard', to: '/faculty/dashboard', icon: LayoutDashboard },
      { label: 'Assigned Students', to: '/faculty/students', icon: Users },
      { label: 'My Subjects', to: '/faculty/courses', icon: BookOpen },
      { label: 'My Timetable', to: '/faculty/timetable', icon: CalendarClock },
    ],
  },
  {
    label: 'Classroom & Grading',
    items: [
      { label: 'Mark Attendance', to: '/faculty/attendance', icon: CalendarCheck },
      { label: 'Assignments', to: '/faculty/assignments', icon: FolderKanban },
      { label: 'Exams & Marks', to: '/faculty/examinations', icon: ClipboardList },
      { label: 'Academic Reports', to: '/faculty/reports', icon: BarChart3 },
    ],
  },
  {
    label: 'Account',
    items: [
      { label: 'Notifications', to: '/faculty/notifications', icon: Bell },
      { label: 'Profile & Settings', to: '/faculty/settings', icon: Settings },
    ],
  },
];

export function FacultyLayout() {
  return (
    <DashboardShell
      navGroups={facultyNavGroups}
      portalTitle="Faculty Portal"
      portalSubtitle="Teaching, Attendance & Gradebook Portal"
      basePath="/faculty"
    />
  );
}
