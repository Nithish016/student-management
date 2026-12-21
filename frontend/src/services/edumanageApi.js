import api from './api';

export const authApi = {
  getOptions: () => api.get('/auth/options').then((r) => r.data),
  updateProfile: (data) => api.put('/auth/profile', data).then((r) => r.data),
  changePassword: (data) => api.put('/auth/change-password', data).then((r) => r.data),
};

export const departmentApi = {
  list: (params) => api.get('/departments', { params }).then((r) => r.data),
  get: (id) => api.get(`/departments/${id}`).then((r) => r.data),
  create: (data) => api.post('/departments', data).then((r) => r.data),
  update: (id, data) => api.put(`/departments/${id}`, data).then((r) => r.data),
  remove: (id) => api.delete(`/departments/${id}`).then((r) => r.data),
};

export const courseApi = {
  list: (params) => api.get('/courses', { params }).then((r) => r.data),
  create: (data) => api.post('/courses', data).then((r) => r.data),
  update: (id, data) => api.put(`/courses/${id}`, data).then((r) => r.data),
  remove: (id) => api.delete(`/courses/${id}`).then((r) => r.data),
};

export const subjectApi = {
  list: (params) => api.get('/subjects', { params }).then((r) => r.data),
  create: (data) => api.post('/subjects', data).then((r) => r.data),
  update: (id, data) => api.put(`/subjects/${id}`, data).then((r) => r.data),
  remove: (id) => api.delete(`/subjects/${id}`).then((r) => r.data),
};

export const studentApi = {
  list: (params) => api.get('/students', { params }).then((r) => r.data),
  get: (id) => api.get(`/students/${id}`).then((r) => r.data),
  create: (data) => api.post('/students', data).then((r) => r.data),
  update: (id, data) => api.put(`/students/${id}`, data).then((r) => r.data),
  toggleStatus: (id, status) => api.patch(`/students/${id}/status`, status ? { status } : {}).then((r) => r.data),
  remove: (id) => api.delete(`/students/${id}`).then((r) => r.data),
};

export const facultyApi = {
  list: (params) => api.get('/faculty', { params }).then((r) => r.data),
  get: (id) => api.get(`/faculty/${id}`).then((r) => r.data),
  create: (data) => api.post('/faculty', data).then((r) => r.data),
  update: (id, data) => api.put(`/faculty/${id}`, data).then((r) => r.data),
  toggleStatus: (id, status) => api.patch(`/faculty/${id}/status`, status ? { status } : {}).then((r) => r.data),
  remove: (id) => api.delete(`/faculty/${id}`).then((r) => r.data),
};

export const attendanceApi = {
  list: (params) => api.get('/attendance', { params }).then((r) => r.data),
  summary: (params) => api.get('/attendance/summary', { params }).then((r) => r.data),
  report: (params) => api.get('/attendance/report', { params }).then((r) => r.data),
  downloadReportPdf: (params) => api.get('/attendance/report/pdf', { params, responseType: 'blob' }).then((r) => r.data),
  markBulk: (data) => api.post('/attendance/bulk', data).then((r) => r.data),
  update: (id, data) => api.put(`/attendance/${id}`, data).then((r) => r.data),
  remove: (id) => api.delete(`/attendance/${id}`).then((r) => r.data),
};

export const examinationApi = {
  list: (params) => api.get('/examinations', { params }).then((r) => r.data),
  create: (data) => api.post('/examinations', data).then((r) => r.data),
  update: (id, data) => api.put(`/examinations/${id}`, data).then((r) => r.data),
  remove: (id) => api.delete(`/examinations/${id}`).then((r) => r.data),
  getGradingRules: () => api.get('/examinations/grading-rules').then((r) => r.data),
  updateGradingRules: (data) => api.put('/examinations/grading-rules', data).then((r) => r.data),
};

export const marksApi = {
  list: (params) => api.get('/marks', { params }).then((r) => r.data),
  analytics: (params) => api.get('/marks/analytics', { params }).then((r) => r.data),
  enterBulk: (data) => api.post('/marks/bulk', data).then((r) => r.data),
  remove: (id) => api.delete(`/marks/${id}`).then((r) => r.data),
  studentReport: (studentId) => api.get(`/marks/report/${studentId}`).then((r) => r.data),
  downloadStudentReportPdf: (studentId) => api.get(`/marks/report/${studentId}/pdf`, { responseType: 'blob' }).then((r) => r.data),
};

export const reportPdfApi = {
  adminStudents: (params) => api.get('/reports/admin/students/pdf', { params, responseType: 'blob' }).then((r) => r.data),
  adminFaculty: (params) => api.get('/reports/admin/faculty/pdf', { params, responseType: 'blob' }).then((r) => r.data),
  adminDepartments: () => api.get('/reports/admin/departments/pdf', { responseType: 'blob' }).then((r) => r.data),
  adminAttendance: (params) => api.get('/reports/admin/attendance/pdf', { params, responseType: 'blob' }).then((r) => r.data),
  adminFees: (params) => api.get('/reports/admin/fees/pdf', { params, responseType: 'blob' }).then((r) => r.data),
  adminEnrollment: () => api.get('/reports/admin/enrollment/pdf', { responseType: 'blob' }).then((r) => r.data),

  facultyAttendance: (params) => api.get('/reports/faculty/attendance/pdf', { params, responseType: 'blob' }).then((r) => r.data),
  facultyPerformance: (params) => api.get('/reports/faculty/performance/pdf', { params, responseType: 'blob' }).then((r) => r.data),
  facultyAssignments: (params) => api.get('/reports/faculty/assignments/pdf', { params, responseType: 'blob' }).then((r) => r.data),

  studentAcademic: () => api.get('/reports/student/academic/pdf', { responseType: 'blob' }).then((r) => r.data),
  studentAttendance: () => api.get('/reports/student/attendance/pdf', { responseType: 'blob' }).then((r) => r.data),
  studentMarksheet: () => api.get('/reports/student/marksheet/pdf', { responseType: 'blob' }).then((r) => r.data),
  studentFees: () => api.get('/reports/student/fees/pdf', { responseType: 'blob' }).then((r) => r.data),
};

export const feeApi = {
  list: (params) => api.get('/fees', { params }).then((r) => r.data),
  analytics: () => api.get('/fees/analytics').then((r) => r.data),
  create: (data) => api.post('/fees', data).then((r) => r.data),
  pay: (id, data) => api.post(`/fees/${id}/pay`, data).then((r) => r.data),
  receipt: (id, paymentId) => api.get(`/fees/${id}/receipt/${paymentId}`).then((r) => r.data),
  downloadReceiptPdf: (id, paymentId) =>
    api.get(`/fees/${id}/receipt/${paymentId}/pdf`, { responseType: 'blob' }).then((r) => r.data),
  remove: (id) => api.delete(`/fees/${id}`).then((r) => r.data),
  structures: (params) => api.get('/fees/structures', { params }).then((r) => r.data),
  createStructure: (data) => api.post('/fees/structures', data).then((r) => r.data),
  updateStructure: (id, data) => api.put(`/fees/structures/${id}`, data).then((r) => r.data),
  removeStructure: (id) => api.delete(`/fees/structures/${id}`).then((r) => r.data),
  applyStructure: (id) => api.post(`/fees/structures/${id}/apply`).then((r) => r.data),
};

export const notificationApi = {
  list: (params) => api.get('/notifications', { params }).then((r) => r.data),
  create: (data) => api.post('/notifications', data).then((r) => r.data),
  markRead: (id) => api.patch(`/notifications/${id}/read`).then((r) => r.data),
  markAllRead: () => api.patch('/notifications/read-all').then((r) => r.data),
  remove: (id) => api.delete(`/notifications/${id}`).then((r) => r.data),
  emailStatus: () => api.get('/notifications/email-status').then((r) => r.data),
  testEmail: (data) => api.post('/notifications/test-email', data).then((r) => r.data),
};

export const analyticsApi = {
  adminDashboard: () => api.get('/analytics/admin-dashboard').then((r) => r.data),
  facultyDashboard: () => api.get('/analytics/faculty-dashboard').then((r) => r.data),
  studentDashboard: () => api.get('/analytics/student-dashboard').then((r) => r.data),
  reports: () => api.get('/analytics/reports').then((r) => r.data),
};

export const timetableApi = {
  list: (params) => api.get('/timetable', { params }).then((r) => r.data),
  today: (params) => api.get('/timetable/today', { params }).then((r) => r.data),
  create: (data) => api.post('/timetable', data).then((r) => r.data),
  update: (id, data) => api.put(`/timetable/${id}`, data).then((r) => r.data),
  remove: (id) => api.delete(`/timetable/${id}`).then((r) => r.data),
};

export const assignmentApi = {
  list: (params) => api.get('/assignments', { params }).then((r) => r.data),
  get: (id) => api.get(`/assignments/${id}`).then((r) => r.data),
  create: (formData) => api.post('/assignments', formData).then((r) => r.data),
  update: (id, formData) => api.put(`/assignments/${id}`, formData).then((r) => r.data),
  remove: (id) => api.delete(`/assignments/${id}`).then((r) => r.data),
  downloadAttachment: (id) =>
    api.get(`/assignments/${id}/attachment`, { responseType: 'blob' }).then((r) => r.data),
  submit: (id, formData) => api.post(`/assignments/${id}/submit`, formData).then((r) => r.data),
  submissions: (id) => api.get(`/assignments/${id}/submissions`).then((r) => r.data),
  downloadSubmission: (submissionId) =>
    api.get(`/assignments/submissions/${submissionId}/download`, { responseType: 'blob' }).then((r) => r.data),
  grade: (submissionId, data) =>
    api.put(`/assignments/submissions/${submissionId}/grade`, data).then((r) => r.data),
};
