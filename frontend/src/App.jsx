import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { ToastProvider } from '@/context/ToastContext';
import { ProtectedRoute, getRoleHomePath } from '@/routes/ProtectedRoute';

import { AdminLayout } from '@/layouts/AdminLayout';
import { FacultyLayout } from '@/layouts/FacultyLayout';
import { StudentLayout } from '@/layouts/StudentLayout';

import { LoginPage } from '@/pages/auth/LoginPage';

import { AdminDashboard } from '@/pages/admin/AdminDashboard';
import { StudentsPage } from '@/pages/admin/StudentsPage';
import { FacultyPage } from '@/pages/admin/FacultyPage';
import { DepartmentsPage } from '@/pages/admin/DepartmentsPage';
import { CoursesSubjectsPage } from '@/pages/admin/CoursesSubjectsPage';

import { FacultyDashboard } from '@/pages/faculty/FacultyDashboard';
import { StudentDashboard } from '@/pages/student/StudentDashboard';

import { AttendancePage } from '@/pages/shared/AttendancePage';
import { ExaminationsPage } from '@/pages/shared/ExaminationsPage';
import { FeesPage } from '@/pages/shared/FeesPage';
import { ReportsPage } from '@/pages/shared/ReportsPage';
import { NotificationsPage } from '@/pages/shared/NotificationsPage';
import { SettingsPage } from '@/pages/shared/SettingsPage';
import { TimetablePage } from '@/pages/shared/TimetablePage';
import { AssignmentsPage } from '@/pages/shared/AssignmentsPage';
import { AssignmentDetailPage } from '@/pages/shared/AssignmentDetailPage';

function RootRedirect() {
  const { user, isAuthenticated, loading } = useAuth();
  if (loading) return null;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <Navigate to={getRoleHomePath(user.role)} replace />;
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<RootRedirect />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<Navigate to="/login" replace />} />

            {/* Admin Portal */}
            <Route element={<ProtectedRoute allowedRoles={['ADMIN']} />}>
              <Route path="/admin" element={<AdminLayout />}>
                <Route index element={<Navigate to="/admin/dashboard" replace />} />
                <Route path="dashboard" element={<AdminDashboard />} />
                <Route path="students" element={<StudentsPage />} />
                <Route path="faculty" element={<FacultyPage />} />
                <Route path="departments" element={<DepartmentsPage />} />
                <Route path="courses" element={<CoursesSubjectsPage />} />
                <Route path="timetable" element={<TimetablePage />} />
                <Route path="assignments" element={<AssignmentsPage />} />
                <Route path="assignments/:id" element={<AssignmentDetailPage />} />
                <Route path="attendance" element={<AttendancePage />} />
                <Route path="examinations" element={<ExaminationsPage />} />
                <Route path="fees" element={<FeesPage />} />
                <Route path="reports" element={<ReportsPage />} />
                <Route path="notifications" element={<NotificationsPage />} />
                <Route path="settings" element={<SettingsPage />} />
              </Route>
            </Route>

            {/* Faculty Portal */}
            <Route element={<ProtectedRoute allowedRoles={['FACULTY']} />}>
              <Route path="/faculty" element={<FacultyLayout />}>
                <Route index element={<Navigate to="/faculty/dashboard" replace />} />
                <Route path="dashboard" element={<FacultyDashboard />} />
                <Route path="students" element={<StudentsPage />} />
                <Route path="courses" element={<CoursesSubjectsPage />} />
                <Route path="timetable" element={<TimetablePage />} />
                <Route path="assignments" element={<AssignmentsPage />} />
                <Route path="assignments/:id" element={<AssignmentDetailPage />} />
                <Route path="attendance" element={<AttendancePage />} />
                <Route path="examinations" element={<ExaminationsPage />} />
                <Route path="reports" element={<ReportsPage />} />
                <Route path="notifications" element={<NotificationsPage />} />
                <Route path="settings" element={<SettingsPage />} />
              </Route>
            </Route>

            {/* Student Portal */}
            <Route element={<ProtectedRoute allowedRoles={['STUDENT']} />}>
              <Route path="/student" element={<StudentLayout />}>
                <Route index element={<Navigate to="/student/dashboard" replace />} />
                <Route path="dashboard" element={<StudentDashboard />} />
                <Route path="timetable" element={<TimetablePage />} />
                <Route path="assignments" element={<AssignmentsPage />} />
                <Route path="assignments/:id" element={<AssignmentDetailPage />} />
                <Route path="attendance" element={<AttendancePage />} />
                <Route path="marks" element={<ExaminationsPage />} />
                <Route path="fees" element={<FeesPage />} />
                <Route path="reports" element={<ReportsPage />} />
                <Route path="notifications" element={<NotificationsPage />} />
                <Route path="settings" element={<SettingsPage />} />
              </Route>
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
