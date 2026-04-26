export interface DashboardStats {
  totalStudents: number;
  todayAttendance: number;
  absentToday: number;
  totalCourses: number;
  totalTeachers: number;
  attendanceRate: number;
}

export const mockDashboardStats: DashboardStats = {
  totalStudents: 168,
  todayAttendance: 135,
  absentToday: 25,
  totalCourses: 6,
  totalTeachers: 5,
  attendanceRate: 85.7,
};

export const mockCourseDistribution = [
  { name: 'Nhập môn lập trình', value: 35 },
  { name: 'Cấu trúc dữ liệu', value: 30 },
  { name: 'Lập trình Web', value: 28 },
  { name: 'Trí tuệ nhân tạo', value: 22 },
  { name: 'Quản trị học', value: 40 },
  { name: 'Marketing', value: 38 },
];
