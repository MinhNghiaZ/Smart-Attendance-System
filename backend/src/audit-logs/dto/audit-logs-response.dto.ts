export type ActivityCategory =
  | 'attendance'
  | 'login'
  | 'face'
  | 'enrollment'
  | 'system';

export type ActivityMethod = 'SELF_CHECKIN' | 'MANUAL' | 'SYSTEM';

export interface AuditLogActorDto {
  userId: string;
  username: string;
  fullName: string;
  email: string;
  role: 'admin' | 'lecturer' | 'student';
}

export interface AuditLogItemDto {
  id: string;
  timestamp: string;
  actor: AuditLogActorDto;
  category: ActivityCategory;
  actionType: string;
  actionLabel: string;
  detail: string;
  method: ActivityMethod;
  deviceInfo: string;
  ipAddress: string;
  status: 'success' | 'failed';
  failureReason: string | null;
  sessionId: string | null;
  subjectCode: string | null;
  roomName: string | null;
  confidence: number | null;
  metadata: Record<string, unknown>;
}

export interface AuditLogsSummaryDto {
  total: number;
  attendanceCount: number;
  aiCheckInCount: number;
  manualCount: number;
  failedCount: number;
  byRole: {
    admin: number;
    lecturer: number;
    student: number;
  };
}

export interface PaginatedAuditLogsResponseDto {
  data: AuditLogItemDto[];
  summary: AuditLogsSummaryDto;
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}
