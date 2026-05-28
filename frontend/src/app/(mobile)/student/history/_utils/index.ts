import type { AttendanceRecord, AttendanceSummaryStats, FilterStatus } from '../_types';

export const MOCK_ATTENDANCE_RECORDS: AttendanceRecord[] = [
  {
    id: '1',
    subject_name: 'Lập trình Web',
    subject_code: 'CS301',
    date: '21/05/2026',
    time: '07:30',
    status: 'present',
    method: 'face_recognition',
    confidence: 98.5,
  },
  {
    id: '2',
    subject_name: 'Cơ sở dữ liệu',
    subject_code: 'CS202',
    date: '21/05/2026',
    time: '09:30',
    status: 'present',
    method: 'face_recognition',
    confidence: 97.2,
  },
  {
    id: '3',
    subject_name: 'Trí tuệ nhân tạo',
    subject_code: 'CS401',
    date: '20/05/2026',
    time: '13:00',
    status: 'late',
    method: 'face_recognition',
    confidence: 95.8,
  },
  {
    id: '4',
    subject_name: 'Mạng máy tính',
    subject_code: 'CS303',
    date: '20/05/2026',
    time: '15:00',
    status: 'present',
    method: 'location',
  },
  {
    id: '5',
    subject_name: 'Lập trình Web',
    subject_code: 'CS301',
    date: '19/05/2026',
    time: '07:30',
    status: 'present',
    method: 'face_recognition',
    confidence: 99.1,
  },
  {
    id: '6',
    subject_name: 'Cơ sở dữ liệu',
    subject_code: 'CS202',
    date: '19/05/2026',
    time: '09:30',
    status: 'absent',
    method: 'manual',
  },
  {
    id: '7',
    subject_name: 'Trí tuệ nhân tạo',
    subject_code: 'CS401',
    date: '16/05/2026',
    time: '13:00',
    status: 'present',
    method: 'face_recognition',
    confidence: 96.4,
  },
  {
    id: '8',
    subject_name: 'Mạng máy tính',
    subject_code: 'CS303',
    date: '15/05/2026',
    time: '15:00',
    status: 'present',
    method: 'face_recognition',
    confidence: 98.0,
  },
  {
    id: '9',
    subject_name: 'Lập trình Web',
    subject_code: 'CS301',
    date: '14/05/2026',
    time: '07:30',
    status: 'late',
    method: 'face_recognition',
    confidence: 94.3,
  },
  {
    id: '10',
    subject_name: 'Cơ sở dữ liệu',
    subject_code: 'CS202',
    date: '13/05/2026',
    time: '09:30',
    status: 'present',
    method: 'location',
  },
  {
    id: '11',
    subject_name: 'Trí tuệ nhân tạo',
    subject_code: 'CS401',
    date: '12/05/2026',
    time: '13:00',
    status: 'absent',
    method: 'manual',
  },
  {
    id: '12',
    subject_name: 'Mạng máy tính',
    subject_code: 'CS303',
    date: '11/05/2026',
    time: '15:00',
    status: 'present',
    method: 'face_recognition',
    confidence: 97.7,
  },
];

export function getStatusConfig(status: AttendanceRecord['status']) {
  const configs = {
    present: {
      label: 'Có mặt',
      color: 'text-emerald-700',
      bgColor: 'bg-emerald-50',
      borderColor: 'border-emerald-200',
      dotColor: 'bg-emerald-500',
    },
    late: {
      label: 'Đi trễ',
      color: 'text-amber-700',
      bgColor: 'bg-amber-50',
      borderColor: 'border-amber-200',
      dotColor: 'bg-amber-500',
    },
    absent: {
      label: 'Vắng mặt',
      color: 'text-red-700',
      bgColor: 'bg-red-50',
      borderColor: 'border-red-200',
      dotColor: 'bg-red-500',
    },
    excused: {
      label: 'Có phép',
      color: 'text-blue-700',
      bgColor: 'bg-blue-50',
      borderColor: 'border-blue-200',
      dotColor: 'bg-blue-500',
    },
  };
  return configs[status];
}

export function computeSummaryStats(records: AttendanceRecord[]): AttendanceSummaryStats {
  return {
    total: records.length,
    present: records.filter((r) => r.status === 'present').length,
    late: records.filter((r) => r.status === 'late').length,
    absent: records.filter((r) => r.status === 'absent').length,
  };
}

export function filterRecords(
  records: AttendanceRecord[],
  filter: FilterStatus
): AttendanceRecord[] {
  if (filter === 'all') return records;
  return records.filter((r) => r.status === filter);
}

export const FILTER_TABS: { key: FilterStatus; label: string }[] = [
  { key: 'all', label: 'Tất cả' },
  { key: 'present', label: 'Có mặt' },
  { key: 'late', label: 'Trễ' },
  { key: 'absent', label: 'Vắng' },
];
