import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronRight, Home } from 'lucide-react';

const LABEL_MAP = {
  admin: 'Admin',
  faculty: 'Faculty',
  student: 'Student',
  dashboard: 'Dashboard',
  students: 'Students',
  departments: 'Departments',
  courses: 'Courses & Subjects',
  attendance: 'Attendance',
  examinations: 'Examinations & Marks',
  marks: 'Marks & Results',
  fees: 'Fees & Receipts',
  reports: 'Reports & Analytics',
  notifications: 'Notifications',
  settings: 'Profile & Settings',
  timetable: 'Timetable',
  assignments: 'Assignments',
};

export function Breadcrumbs({ basePath = '/admin' }) {
  const { pathname } = useLocation();
  const segments = pathname.split('/').filter(Boolean);

  if (segments.length === 0) return null;

  return (
    <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-slate-500">
      <Link
        to={`${basePath}/dashboard`}
        className="flex items-center gap-1 hover:text-indigo-700 transition-colors"
      >
        <Home className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">Home</span>
      </Link>
      {segments.map((seg, idx) => {
        const to = `/${segments.slice(0, idx + 1).join('/')}`;
        const isLast = idx === segments.length - 1;
        const label = LABEL_MAP[seg] || seg.charAt(0).toUpperCase() + seg.slice(1);
        return (
          <React.Fragment key={to}>
            <ChevronRight className="h-3.5 w-3.5 text-slate-300" />
            {isLast ? (
              <span className="font-semibold text-slate-800">{label}</span>
            ) : (
              <Link to={to} className="hover:text-indigo-700 transition-colors">
                {label}
              </Link>
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
}
