export interface User {
  userId: string;
  username: string;
  email: string;
  fullName: string;
  role: 'admin' | 'lecturer' | 'student';
  avatarUrl: string | null;
  isActive: boolean;
  mustChangePassword: boolean;
  createdAt: string | null;
  temporaryPassword?: string;
  studentId?: string; // Tạm thời để dùng cho frontend nếu cần
  hasFaceRegistered?: boolean;
}

export interface Subject {
  id: string;
  code: string;
  name: string;
  credits: number;
}

export interface Room {
  id: string;
  name: string;
  capacity: number;
  latitude?: number;
  longitude?: number;
  radius?: number;
}

export interface Semester {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
}

export interface ClassSection {
  id: string;
  subjectId: string;
  semesterId: string;
  lecturerId: string;
  name: string;
  subject?: Subject;
  lecturer?: User;
}

export interface ClassSession {
  id: string;
  classSectionId: string;
  roomId: string;
  startTime: string;
  endTime: string;
  requireFace: boolean;
  requireGps: boolean;
  requireNetwork: boolean;
  room?: Room;
}

export interface AttendanceRecord {
  id: string;
  sessionId: string;
  studentId: string;
  status: 'PRESENT' | 'ABSENT' | 'LATE';
  checkInTime?: string;
  isManual: boolean;
}

export interface Dispute {
  id: string;
  attendanceId: string;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  evidenceUrl?: string;
  createdAt: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}
