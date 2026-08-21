import type { TodaySession, StudentUser } from '../_types';

// ── Mock Data ──────────────────────────────────────────────
export const MOCK_USER: StudentUser = {
  id: '1',
  full_name: 'John Doe',
  student_code: '21110001',
  email: 'johndoe.student@university.edu',
  avatar_initial: 'J',
};

// ── Helpers ────────────────────────────────────────────────
const DAYS = {
  vi: [
    'Chủ Nhật',
    'Thứ Hai',
    'Thứ Ba',
    'Thứ Tư',
    'Thứ Năm',
    'Thứ Sáu',
    'Thứ Bảy',
  ],
  en: [
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
  ]
};

export function getDayLabel(date: Date, lang: 'vi' | 'en' = 'vi'): string {
  return DAYS[lang][date.getDay()];
}

export function formatDate(date: Date): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export interface StatusConfig {
  label: string;
  color: string;
  bgColor: string;
  icon: string;
}

export function getStatusConfig(
  status: TodaySession['attendanceStatus'],
  lang: 'vi' | 'en' = 'vi',
): StatusConfig {
  const isVi = lang === 'vi';
  switch (status) {
    case 'present':
      return {
        label: isVi ? 'Có mặt' : 'Present',
        color: '#10b981',
        bgColor: '#ecfdf5',
        icon: 'LuCheckCircle',
      };
    case 'late':
      return {
        label: isVi ? 'Đi trễ' : 'Late',
        color: '#f59e0b',
        bgColor: '#fffbeb',
        icon: 'LuClock',
      };
    case 'absent':
      return {
        label: isVi ? 'Vắng mặt' : 'Absent',
        color: '#ef4444',
        bgColor: '#fef2f2',
        icon: 'LuXCircle',
      };
    case 'excused':
      return {
        label: isVi ? 'Có phép' : 'Excused',
        color: '#3b82f6',
        bgColor: '#eff6ff',
        icon: 'LuInfo',
      };
    case 'pending':
    default:
      return {
        label: isVi ? 'Chưa điểm danh' : 'Not Checked In',
        color: '#6b7280',
        bgColor: '#f3f4f6',
        icon: 'LuCircleDot',
      };
  }
}
