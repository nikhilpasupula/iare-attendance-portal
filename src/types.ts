export interface FacultyUser {
  userId: number;
  username: string;
  fullName: string;
  department: string;
  role: 'faculty' | 'coordinator';
}

export interface FacultyAccountRow {
  id: number;
  username: string;
  full_name: string;
  department: string;
  role: 'faculty' | 'coordinator';
  is_active: number;
  created_at: string;
}

export interface BatchAttendanceSummary {
  sessionId: number;
  marked: boolean;
  presentCount: number;
  absentCount: number;
  totalCount: number;
  markedByName: string;
  markedByUsername: string;
  updatedAt: string;
}

export interface BatchInfo {
  batch: string;
  group: 'Group A' | 'Group B' | 'Other';
  totalStudents: number;
  patBatches: string[];
  branches: Record<string, number>;
  attendance: BatchAttendanceSummary | null;
}

export type AttendanceStatus = 'P' | 'A' | null;

export interface StudentAttendanceRow {
  id: number;
  sno: number;
  masterSno?: number;
  rollNo: string;
  name: string;
  branch: string;
  patBatch: string;
  batch: string;
  status: AttendanceStatus;
  remarks: string;
}

export interface AttendanceSessionSummary {
  id: number;
  batch: string;
  date: string;
  sessionSlot: 'FN' | 'AN';
  markedByUsername: string;
  markedByName: string;
  totalCount: number;
  presentCount: number;
  absentCount: number;
  updatedAt: string;
}

export interface ReportSettings {
  institutionName: string;
  institutionSubtitle: string;
  institutionAddress: string;
  centreName: string;
  semesterTitle: string;
  reportTitle: string;
  signatoryTitle: string;
  logoDataUrl: string;
}
