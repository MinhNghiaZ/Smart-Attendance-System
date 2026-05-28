import { Subject, Semester } from '../_types';

export const MOCK_SUBJECTS: Subject[] = [
  { id: '1', name: 'Nhập môn Lập trình', code: 'CSE101', credit: 3, sectionsCount: 5 },
  { id: '2', name: 'Cấu trúc dữ liệu và giải thuật', code: 'CSE102', credit: 4, sectionsCount: 3 },
  { id: '3', name: 'Toán rời rạc', code: 'MAT101', credit: 3, sectionsCount: 4 },
  { id: '4', name: 'Kiến trúc máy tính', code: 'CSE201', credit: 3, sectionsCount: 2 },
  { id: '5', name: 'Hệ điều hành', code: 'CSE202', credit: 3, sectionsCount: 3 },
  { id: '6', name: 'Mạng máy tính', code: 'CSE203', credit: 4, sectionsCount: 2 },
];

export const MOCK_SEMESTERS: Semester[] = [
  { id: '1', name: 'Fall 2026', startDate: '2026-09-01', endDate: '2026-12-31', isActive: true },
  { id: '2', name: 'Summer 2026', startDate: '2026-06-01', endDate: '2026-08-30', isActive: false },
  { id: '3', name: 'Spring 2026', startDate: '2026-01-15', endDate: '2026-05-30', isActive: false },
];
