import type { AttendanceRecord, DailyAttendance } from '../types/attendance';

export const mockAttendanceRecords: AttendanceRecord[] = [
  { id: '1', studentId: 'SV001', studentName: 'Nguyễn Văn An', courseId: 'CS101', courseName: 'Nhập môn lập trình', date: '2026-04-26', time: '07:35', status: 'present', method: 'face', teacherId: 'GV001', teacherName: 'TS. Nguyễn Văn Hùng' },
  { id: '2', studentId: 'SV002', studentName: 'Trần Thị Bích', courseId: 'CS101', courseName: 'Nhập môn lập trình', date: '2026-04-26', time: '07:30', status: 'present', method: 'face', teacherId: 'GV001', teacherName: 'TS. Nguyễn Văn Hùng' },
  { id: '3', studentId: 'SV003', studentName: 'Lê Hoàng Cường', courseId: 'CS101', courseName: 'Nhập môn lập trình', date: '2026-04-26', time: '07:52', status: 'late', method: 'face', teacherId: 'GV001', teacherName: 'TS. Nguyễn Văn Hùng' },
  { id: '4', studentId: 'SV004', studentName: 'Phạm Minh Đức', courseId: 'CS101', courseName: 'Nhập môn lập trình', date: '2026-04-26', time: '', status: 'absent', method: 'manual', teacherId: 'GV001', teacherName: 'TS. Nguyễn Văn Hùng' },
  { id: '5', studentId: 'SV006', studentName: 'Võ Đình Khôi', courseId: 'CS101', courseName: 'Nhập môn lập trình', date: '2026-04-26', time: '07:28', status: 'present', method: 'gps', teacherId: 'GV001', teacherName: 'TS. Nguyễn Văn Hùng' },
  { id: '6', studentId: 'SV008', studentName: 'Bùi Quang Minh', courseId: 'CS101', courseName: 'Nhập môn lập trình', date: '2026-04-26', time: '', status: 'excused', method: 'manual', teacherId: 'GV001', teacherName: 'TS. Nguyễn Văn Hùng' },
  { id: '7', studentId: 'SV001', studentName: 'Nguyễn Văn An', courseId: 'CS201', courseName: 'Lập trình Web', date: '2026-04-25', time: '13:05', status: 'present', method: 'face', teacherId: 'GV001', teacherName: 'TS. Nguyễn Văn Hùng' },
  { id: '8', studentId: 'SV003', studentName: 'Lê Hoàng Cường', courseId: 'CS201', courseName: 'Lập trình Web', date: '2026-04-25', time: '', status: 'absent', method: 'manual', teacherId: 'GV001', teacherName: 'TS. Nguyễn Văn Hùng' },
  { id: '9', studentId: 'SV002', studentName: 'Trần Thị Bích', courseId: 'CS102', courseName: 'Cấu trúc dữ liệu', date: '2026-04-24', time: '09:20', status: 'present', method: 'face', teacherId: 'GV002', teacherName: 'ThS. Trần Thị Mai' },
  { id: '10', studentId: 'SV004', studentName: 'Phạm Minh Đức', courseId: 'CS102', courseName: 'Cấu trúc dữ liệu', date: '2026-04-24', time: '09:15', status: 'present', method: 'gps', teacherId: 'GV002', teacherName: 'ThS. Trần Thị Mai' },
];

export const mockDailyAttendance: DailyAttendance[] = [
  { date: '2026-04-20', present: 142, absent: 18, late: 8, total: 168 },
  { date: '2026-04-21', present: 138, absent: 22, late: 8, total: 168 },
  { date: '2026-04-22', present: 150, absent: 12, late: 6, total: 168 },
  { date: '2026-04-23', present: 145, absent: 15, late: 8, total: 168 },
  { date: '2026-04-24', present: 148, absent: 14, late: 6, total: 168 },
  { date: '2026-04-25', present: 140, absent: 20, late: 8, total: 168 },
  { date: '2026-04-26', present: 135, absent: 25, late: 8, total: 168 },
];
