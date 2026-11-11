export interface AttendanceRecord {
  id: string;
  subject_name: string;
  subject_code: string;
  date: string; // DD/MM/YYYY
  time: string; // HH:mm
  status: 'present' | 'late' | 'absent' | 'excused';
  method: 'face_recognition' | 'manual' | 'location';
  confidence?: number;
  semester: string;
  note?: string;
}

export type FilterStatus = 'all' | 'present' | 'late' | 'absent';
export type SortOption = 'date_desc' | 'date_asc' | 'subject_asc' | 'subject_desc';

export interface StatusConfig {
  label: string;
  color: string;
  bgColor: string;
  icon: string;
}

export interface AttendanceSummaryStats {
  total: number;
  present: number;
  late: number;
  absent: number;
}
