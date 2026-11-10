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
  hasRegisteredFace?: boolean;
  isTwoFactorEnabled?: boolean;
}

export interface Subject {
  subjectId: string;
  code: string;
  name: string;
  credit: number;
  description?: string | null;
  isActive: boolean;
}

export interface Room {
  roomId: string;
  room: string;
  building: string;
  floor: number;
  latitude: number;
  longitude: number;
  radius: number;
  isActive: boolean;
  schedulesCount?: number;
}

export interface Semester {
  semesterId: string;
  code?: string | null;
  semesterName: string;
  semesterStartDate: string;
  semesterEndDate: string;
  isActive: boolean;
  status: 'active' | 'upcoming' | 'closed' | 'inactive';
}

export interface ClassSection {
  id: string;
  subjectId: string;
  semesterId: string;
  lecturerId: string;
  name: string;
  earlyBufferMinutes?: number | null;
  gracePeriodMinutes?: number | null;
  maxLateMinutes?: number | null;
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
  earlyBufferMinutes?: number | null;
  gracePeriodMinutes?: number | null;
  maxLateMinutes?: number | null;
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
  disputeId?: string;
  attendanceId: string;
  studentName?: string;
  mssv?: string;
  classId?: string;
  className?: string;
  sessionDate?: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected' | 'PENDING' | 'APPROVED' | 'REJECTED';
  evidenceUrl?: string | null;
  submittedAt?: string;
  createdAt: string;
  originalStatus?: 'late' | 'absent';
  lecturerNote?: string | null;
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

