import type { AttendanceRecord, AttendanceSummaryStats, FilterStatus } from '../_types';



export function getStatusConfig(status: AttendanceRecord['status'], lang: 'vi' | 'en' = 'vi') {
  const isVi = lang === 'vi';
  const configs = {
    present: {
      label: isVi ? 'Có mặt' : 'Present',
      color: 'text-emerald-700',
      bgColor: 'bg-emerald-50',
      borderColor: 'border-emerald-200',
      dotColor: 'bg-emerald-500',
    },
    late: {
      label: isVi ? 'Đi trễ' : 'Late',
      color: 'text-amber-700',
      bgColor: 'bg-amber-50',
      borderColor: 'border-amber-200',
      dotColor: 'bg-amber-500',
    },
    absent: {
      label: isVi ? 'Vắng mặt' : 'Absent',
      color: 'text-red-700',
      bgColor: 'bg-red-50',
      borderColor: 'border-red-200',
      dotColor: 'bg-red-500',
    },
    excused: {
      label: isVi ? 'Có phép' : 'Excused',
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


import type { SortOption } from '../_types';

export function sortRecords(records: AttendanceRecord[], sort: SortOption): AttendanceRecord[] {
  return [...records].sort((a, b) => {
    if (sort === 'date_desc' || sort === 'date_asc') {
      const dateA = new Date(a.date.split('/').reverse().join('-') + 'T' + a.time);
      const dateB = new Date(b.date.split('/').reverse().join('-') + 'T' + b.time);
      return sort === 'date_desc' ? dateB.getTime() - dateA.getTime() : dateA.getTime() - dateB.getTime();
    } else {
      const compare = a.subject_name.localeCompare(b.subject_name);
      return sort === 'subject_asc' ? compare : -compare;
    }
  });
}
