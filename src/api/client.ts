import type {
  AttendanceSessionSummary,
  BatchInfo,
  FacultyAccountRow,
  FacultyUser,
  ReportSettings,
  StudentAttendanceRow,
} from '../types';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getMe: () => request<{ user: FacultyUser }>('/api/auth/me'),

  login: (username: string, password: string) =>
    request<{ user: FacultyUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),

  logout: () =>
    request<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
    }),

  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ ok: boolean }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),

  listFaculty: () => request<{ faculty: FacultyAccountRow[] }>('/api/auth/faculty'),

  createFaculty: (payload: {
    username: string;
    fullName: string;
    department: string;
    role: 'faculty' | 'coordinator';
    password: string;
  }) =>
    request<{ ok: boolean }>('/api/auth/faculty', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateFaculty: (id: number, payload: { isActive?: boolean; newPassword?: string }) =>
    request<{ ok: boolean }>(`/api/auth/faculty/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getBatches: (date: string, sessionSlot: 'FN' | 'AN') =>
    request<{
      date: string;
      sessionSlot: 'FN' | 'AN';
      totalStudents: number;
      batches: BatchInfo[];
    }>(`/api/batches?date=${encodeURIComponent(date)}&session=${encodeURIComponent(sessionSlot)}`),

  getBatchStudents: (batch: string, date: string, sessionSlot: 'FN' | 'AN') =>
    request<{
      batch: string;
      date: string;
      sessionSlot: 'FN' | 'AN';
      savedSession: {
        id: number;
        markedByName: string;
        markedByUsername: string;
        updatedAt: string;
        presentCount: number;
        absentCount: number;
        totalCount: number;
      } | null;
      students: StudentAttendanceRow[];
    }>(
      `/api/batches/${encodeURIComponent(batch)}/students?date=${encodeURIComponent(date)}&session=${encodeURIComponent(
        sessionSlot
      )}`
    ),

  saveAttendance: (payload: {
    batch: string;
    date: string;
    sessionSlot: 'FN' | 'AN';
    records: Array<{ studentId: number; status: 'P' | 'A'; remarks: string }>;
  }) =>
    request<{ ok: boolean; session: AttendanceSessionSummary }>('/api/attendance/save', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getHistory: (filters?: { batch?: string; date?: string; session?: string }) => {
    const params = new URLSearchParams();
    if (filters?.batch) params.set('batch', filters.batch);
    if (filters?.date) params.set('date', filters.date);
    if (filters?.session) params.set('session', filters.session);
    const qs = params.toString();
    return request<{ sessions: AttendanceSessionSummary[] }>(`/api/attendance/history${qs ? `?${qs}` : ''}`);
  },

  getSessionDetail: (id: number) =>
    request<{
      session: AttendanceSessionSummary;
      records: Array<{
        id: number;
        sno: number;
        rollNo: string;
        name: string;
        branch: string;
        patBatch: string;
        batch: string;
        status: 'P' | 'A';
        remarks: string;
      }>;
    }>(`/api/attendance/session/${id}`),

  deleteSession: (id: number) =>
    request<{ ok: boolean }>(`/api/attendance/session/${id}`, { method: 'DELETE' }),

  importStudents: (
    students: Array<{ rollNo: string; name: string; branch: string; patBatch?: string; batch: string }>,
    mode: 'replace' | 'append'
  ) =>
    request<{ ok: boolean; importedCount: number; batches: Record<string, number> }>('/api/students/import', {
      method: 'POST',
      body: JSON.stringify({ students, mode }),
    }),

  getSettings: () => request<{ settings: ReportSettings }>('/api/settings'),

  updateSettings: (settings: ReportSettings) =>
    request<{ ok: boolean; settings: ReportSettings }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify({ settings }),
    }),
};
