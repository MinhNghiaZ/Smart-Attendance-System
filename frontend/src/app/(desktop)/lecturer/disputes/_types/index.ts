export type DisputeStatus = 'pending' | 'approved' | 'rejected';

export interface Dispute {
  id: string;
  disputeId?: string;
  attendanceId?: string;
  studentName: string;
  mssv: string;
  className: string;
  classId: string;
  sessionDate: string;
  reason: string;
  evidenceUrl: string | null;
  status: DisputeStatus;
  submittedAt: string;
  originalStatus: 'absent' | 'late';
  lecturerNote?: string | null;
}
