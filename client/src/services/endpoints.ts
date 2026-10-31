import axios from 'axios';
import api from './api';
import type {
  ApiResponse,
  Student,
  Course,
  ClassSession,
  AttendanceRecord,
  AttendanceSummary,
  Announcement,
  RoutineSlot,
  Notification,
  User,
  PublicStudentProfile,
} from '@/types';

const publicClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  headers: { 'Content-Type': 'application/json' },
});

export interface AppConfig {
  appMode: 'general' | 'advanced';
  department: string;
  departments?: Array<{ code: string; name: string }>;
  currentSemester: number;
  termLabel?: string;
  termCount?: number;
  termMonths?: number;
  termStartMonth?: number;
  attendanceThreshold: number;
  academicYear: string;
}

export interface AlertPreferences {
  pushEnabled: boolean;
  emailEnabled: boolean;
  smsEnabled: boolean;
  lowAttendance: boolean;
  announcements: boolean;
  reminders: boolean;
  leaveUpdates: boolean;
}

export const publicApi = {
  getConfig: () => publicClient.get<ApiResponse<AppConfig>>('/public/config'),
  getStudentProfile: (studentId: string) =>
    publicClient.get<ApiResponse<PublicStudentProfile>>(
      `/public/students/${encodeURIComponent(studentId)}`
    ),
};

export const authApi = {
  login: (email: string, password: string) => api.post('/auth/login', { email, password }),
  logout: () => api.post('/auth/logout'),
  me: () => api.get<ApiResponse<User>>('/auth/me'),
  changePassword: (currentPassword: string, newPassword: string) =>
    api.patch<ApiResponse<{ accessToken: string }>>('/auth/change-password', { currentPassword, newPassword }),
  requestEmailCode: (email: string) =>
    api.post<ApiResponse<{ sent: boolean; devCode?: string }>>('/auth/email/request-code', { email }),
  verifyEmail: (code: string) => api.post<ApiResponse<{ email: string }>>('/auth/email/verify', { code }),
  registerStudent: (data: {
    name: string;
    email: string;
    password: string;
    studentId: string;
    department: string;
    section: string;
    batchYear: number;
    phone?: string;
  }) => api.post('/auth/register-student', data),
  forgotPassword: (email: string) => api.post('/auth/forgot-password', { email }),
  resetPassword: (token: string, newPassword: string) =>
    api.post('/auth/reset-password', { token, newPassword }),
};

export const teacherApi = {
  dashboard: () => api.get('/teacher/dashboard'),
  profile: () => api.get('/teacher/profile'),
};

export const adminAcademicApi = {
  faculty: (params?: { department?: string }) =>
    api.get('/admin/academic/faculty', { params }),
  representatives: (params?: { department?: string; semester?: number; section?: string }) =>
    api.get('/admin/academic/representatives', { params }),
};

export const adminStudentsApi = {
  list: (params?: Record<string, string | number>) =>
    api.get<ApiResponse<Student[]>>('/admin/students', { params }),
  get: (id: string) => api.get<ApiResponse<Student>>(`/admin/students/${id}`),
  getProfile: (id: string) =>
    api.get<ApiResponse<PublicStudentProfile>>(`/admin/students/${encodeURIComponent(id)}/profile`),
  create: (data: Partial<Student>) => api.post('/admin/students', data),
  update: (id: string, data: Partial<Student>) => api.patch(`/admin/students/${id}`, data),
  delete: (id: string) => api.delete(`/admin/students/${id}`),
  resetPassword: (id: string) => api.post(`/admin/students/${encodeURIComponent(id)}/reset-password`),
};

export interface AuditLogRow {
  id: string;
  actorName: string | null;
  actorRole: string | null;
  action: string;
  path: string | null;
  status: number | null;
  ip: string | null;
  detail: string | null;
  createdAt: string;
}

export const adminLogsApi = {
  list: (params: { q?: string; role?: string; before?: string; limit?: number }) =>
    api.get<ApiResponse<{ items: AuditLogRow[]; nextBefore: string | null }>>('/admin/logs', { params }),
};

export const adminCoursesApi = {
  list: (params?: Record<string, string | number>) =>
    api.get<ApiResponse<Course[]>>('/admin/courses', { params }),
  create: (data: Partial<Course>) => api.post('/admin/courses', data),
  update: (id: string, data: Partial<Course>) => api.patch(`/admin/courses/${id}`, data),
  delete: (id: string) => api.delete(`/admin/courses/${id}`),
  enroll: (id: string, studentIds: string[]) =>
    api.post(`/admin/courses/${id}/enroll`, { studentIds }),
  getStudents: (id: string) => api.get(`/admin/courses/${id}/students`),
};

export const adminSessionsApi = {
  list: (params?: Record<string, string>) =>
    api.get<ApiResponse<ClassSession[]>>('/admin/sessions', { params }),
  create: (data: Partial<ClassSession>) => api.post('/admin/sessions', data),
  getAttendance: (id: string) => api.get(`/admin/sessions/${id}/attendance`),
  submitAttendance: (id: string, records: Array<{ studentId: string; status: string; remarks?: string }>) =>
    api.post(`/admin/sessions/${id}/attendance`, { records }),
  createQr: (id: string, minutes = 15) =>
    api.post<ApiResponse<{ token: string; expiresAt: string; sessionId: string; windowMinutes: number }>>(
      `/admin/sessions/${id}/qr`,
      { minutes }
    ),
};

export const adminAttendanceApi = {
  patch: (id: string, data: { status?: string; remarks?: string }) =>
    api.patch(`/admin/attendance/${id}`, data),
};

export const adminAnnouncementsApi = {
  list: () => api.get<ApiResponse<Announcement[]>>('/admin/announcements'),
  create: (data: Partial<Announcement>) => api.post('/admin/announcements', data),
  update: (id: string, data: Partial<Announcement>) => api.patch(`/admin/announcements/${id}`, data),
  delete: (id: string) => api.delete(`/admin/announcements/${id}`),
};

export const adminRoutineApi = {
  list: (params?: { department?: string; semester?: number; section?: string }) =>
    api.get<ApiResponse<RoutineSlot[]>>('/admin/routine', { params }),
  create: (data: {
    courseId: string;
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    roomNumber?: string;
    section?: string;
  }) => api.post('/admin/routine', data),
  update: (id: string, data: Partial<RoutineSlot>) => api.patch(`/admin/routine/${id}`, data),
  delete: (id: string) => api.delete(`/admin/routine/${id}`),
  importSlots: (slots: Array<{
    courseId: string;
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    roomNumber?: string;
    section?: string;
    shift?: string;
    teacherAcronym?: string;
  }>) => api.post('/admin/routine/import', { slots }),
};

export const adminReportsApi = {
  dashboard: () => api.get('/admin/reports/dashboard'),
  trend: (days?: number) => api.get('/admin/reports/trend', { params: { days } }),
  lowAttendance: () => api.get('/admin/reports/low-attendance'),
  todaySessions: () => api.get('/admin/reports/today-sessions'),
  report: (params?: Record<string, string>) => api.get('/admin/reports/attendance', { params }),
  exportReport: (params: Record<string, string>) =>
    api.get('/admin/reports/export', { params, responseType: 'blob' }),
  getSettings: () => api.get('/admin/reports/settings'),
  updateSettings: (data: Record<string, string>) => api.patch('/admin/reports/settings', data),
  updateProfile: (data: Partial<User>) => api.patch('/admin/reports/profile', data),
};

export const studentApi = {
  profile: () => api.get<ApiResponse<User>>('/student/profile'),
  updateProfile: (data: {
    name: string;
    phone?: string;
    department: string;
    section: string;
    address?: string;
  }) => api.patch('/student/profile', data),
  uploadAvatar: (file: File) => {
    const form = new FormData();
    form.append('avatar', file);
    return api.post('/student/profile/avatar', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  courses: () => api.get<ApiResponse<Course[]>>('/student/courses'),
  availableCourses: () => api.get<ApiResponse<Course[]>>('/student/courses/available'),
  retakeCourses: (semester?: number) =>
    api.get<ApiResponse<Course[]>>('/student/courses/retake-available', {
      params: semester != null ? { semester } : undefined,
    }),
  enrollCourse: (id: string, options?: { retake?: boolean }) =>
    api.post(`/student/courses/${id}/enroll`, options ?? {}),
  dropCourse: (id: string) => api.delete(`/student/courses/${id}/enroll`),
  attendance: (courseId?: string) =>
    api.get<ApiResponse<AttendanceRecord[]>>('/student/attendance', { params: { courseId } }),
  summary: () => api.get<ApiResponse<AttendanceSummary>>('/student/attendance/summary'),
  announcements: () => api.get<ApiResponse<Announcement[]>>('/student/announcements'),
  routine: () => api.get<ApiResponse<RoutineSlot[]>>('/student/routine'),
  notifications: () => api.get<ApiResponse<Notification[]>>('/student/notifications'),
  unreadCount: () => api.get<ApiResponse<{ count: number }>>('/student/notifications/unread-count'),
  markRead: (id: string) => api.patch(`/student/notifications/${id}/read`),
  markAllRead: () => api.patch('/student/notifications/read-all'),
  checkIn: (token: string) => api.post('/student/attendance/check-in', { token }),
  leaves: () => api.get('/student/leave'),
  createLeave: (data: { dateFrom: string; dateTo: string; courseIds: string[]; reason: string; note?: string }) =>
    api.post('/student/leave', data),
};

export const leaveApi = {
  inbox: (params?: Record<string, string>) => api.get('/admin/leave', { params }),
  review: (id: string, data: { decision: 'approved' | 'rejected'; reviewNote?: string }) =>
    api.patch(`/admin/leave/${id}`, data),
};

export const departmentApi = {
  list: () => api.get<ApiResponse<Array<{ id: string; code: string; name: string }>>>('/admin/departments'),
  create: (data: { code: string; name: string }) => api.post('/admin/departments', data),
};

export const alertsApi = {
  preferences: () => api.get<ApiResponse<AlertPreferences>>('/alerts/preferences'),
  savePreferences: (data: AlertPreferences) => api.patch('/alerts/preferences', data),
  vapidPublicKey: () => api.get<ApiResponse<{ publicKey: string }>>('/alerts/vapid-public-key'),
  subscribePush: (subscription: PushSubscriptionJSON) => api.post('/alerts/push-subscription', subscription),
  weeklyDefaulters: () => api.post('/alerts/weekly-defaulters'),
};

export type ImportRowData = {
  studentId: string;
  name: string;
  program: string;
  section: string;
  level?: number;
  batchYear?: number;
  email?: string;
  phone?: string;
  guardianName?: string;
  guardianPhone?: string;
};
export type ImportPreviewRow = { row: number; status: 'new' | 'exists' | 'error'; messages: string[]; data: ImportRowData };
export type ImportPreview = {
  rows: ImportPreviewRow[];
  newPrograms: string[];
  summary: { total: number; new: number; exists: number; error: number };
};

export type ImportDefaults = { program?: string; level?: string; section?: string; batchYear?: string };

export const adminImportApi = {
  template: async () => (await api.get<Blob>('/admin/import/template', { responseType: 'blob' })).data,
  /** accepts a spreadsheet or a photo; `defaults` fill any blank cell */
  preview: (file: File, defaults: ImportDefaults = {}) => {
    const body = new FormData();
    Object.entries(defaults).forEach(([k, v]) => v && body.append(k, v));
    body.append('file', file);
    // let the browser set the multipart boundary instead of the JSON default header
    return api.post<ApiResponse<ImportPreview>>('/admin/import/students/preview', body, {
      headers: { 'Content-Type': undefined },
      timeout: 120_000, // reading a photo can take a while
    });
  },
  /** re-checks rows the admin corrected in the review table */
  validate: (rows: Array<ImportRowData & { row: number }>, defaults: ImportDefaults = {}) =>
    api.post<ApiResponse<ImportPreview>>('/admin/import/students/validate', { rows, defaults }),
  commit: (rows: ImportRowData[]) =>
    api.post<ApiResponse<{ created: number; failed: Array<{ studentId: string; message: string }> }>>(
      '/admin/import/students/commit',
      { rows }
    ),
};
