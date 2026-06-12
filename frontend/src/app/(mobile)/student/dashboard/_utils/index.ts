import type { TodaySession, StudentUser } from '../_types';

// ── Mock Data ──────────────────────────────────────────────
export const MOCK_USER: StudentUser = {
  id: '1',
  full_name: 'John Doe',
  student_code: '21110001',
  email: 'johndoe.student@university.edu',
  avatar_initial: 'J',
};

export const MOCK_TODAY_SESSIONS: TodaySession[] = [
  {
    session_id: '1',
    subject_name: 'Web Programming',
    subject_code: 'CS101',
    room_name: 'A301',
    start_time: '07:30',
    end_time: '09:30',
    status: 'pending',
  },
  {
    session_id: '2',
    subject_name: 'Database Systems',
    subject_code: 'CS201',
    room_name: 'B205',
    start_time: '09:45',
    end_time: '11:45',
    status: 'pending',
  },
  {
    session_id: '3',
    subject_name: 'Artificial Intelligence',
    subject_code: 'CS301',
    room_name: 'C102',
    start_time: '13:00',
    end_time: '15:00',
    status: 'pending',
  },
  {
    session_id: '4',
    subject_name: 'Test 1',
    subject_code: 'TEST1',
    room_name: 'Online',
    start_time: '15:00',
    end_time: '23:59',
    status: 'pending',
  },
];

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
  status: TodaySession['status'],
): StatusConfig {
  switch (status) {
    case 'present':
      return {
        label: 'Có mặt',
        color: '#10b981',
        bgColor: '#ecfdf5',
        icon: 'LuCheckCircle',
      };
    case 'late':
      return {
        label: 'Đi trễ',
        color: '#f59e0b',
        bgColor: '#fffbeb',
        icon: 'LuClock',
      };
    case 'absent':
      return {
        label: 'Vắng mặt',
        color: '#ef4444',
        bgColor: '#fef2f2',
        icon: 'LuXCircle',
      };
    case 'pending':
    default:
      return {
        label: 'Chưa điểm danh',
        color: '#6b7280',
        bgColor: '#f3f4f6',
        icon: 'LuCircleDot',
      };
  }
}
