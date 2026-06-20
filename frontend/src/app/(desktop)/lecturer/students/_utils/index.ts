import type { LecturerStudent } from '../_types';

export const LECTURER_STUDENTS: LecturerStudent[] = [
  { id: "u1", mssv: "21110001", name: "Nguyễn Văn An", email: "an.nv@eiu.edu.vn", avatar: "NA", className: "Web Programming", classId: "WP301", faceRegistered: true, attendanceRate: 95, isActive: true },
  { id: "u2", mssv: "21110002", name: "Trần Thị Bích", email: "bich.tt@eiu.edu.vn", avatar: "TB", className: "Web Programming", classId: "WP301", faceRegistered: true, attendanceRate: 88, isActive: true },
  { id: "u3", mssv: "21110003", name: "Lê Minh Châu", email: "chau.lm@eiu.edu.vn", avatar: "LC", className: "Web Programming", classId: "WP301", faceRegistered: false, attendanceRate: 72, isActive: true },
  { id: "u4", mssv: "21110004", name: "Phạm Đức Dũng", email: "dung.pd@eiu.edu.vn", avatar: "PD", className: "Software Engineering", classId: "SE201", faceRegistered: true, attendanceRate: 60, isActive: true },
  { id: "u5", mssv: "21110005", name: "Hoàng Thị Vy", email: "vy.ht@eiu.edu.vn", avatar: "HV", className: "Software Engineering", classId: "SE201", faceRegistered: true, attendanceRate: 92, isActive: true },
  { id: "u6", mssv: "21110006", name: "Võ Quốc Phong", email: "phong.vq@eiu.edu.vn", avatar: "VP", className: "Database Systems", classId: "DB301", faceRegistered: true, attendanceRate: 97, isActive: true },
  { id: "u7", mssv: "21110007", name: "Ngô Thanh Tâm", email: "tam.nt@eiu.edu.vn", avatar: "NT", className: "Database Systems", classId: "DB301", faceRegistered: false, attendanceRate: 45, isActive: false },
  { id: "u8", mssv: "21110008", name: "Đỗ Hồng Hạnh", email: "hanh.dh@eiu.edu.vn", avatar: "DH", className: "Artificial Intelligence", classId: "AI405", faceRegistered: true, attendanceRate: 85, isActive: true },
  { id: "u9", mssv: "21110009", name: "Bùi Anh Tuấn", email: "tuan.ba@eiu.edu.vn", avatar: "BT", className: "Artificial Intelligence", classId: "AI405", faceRegistered: true, attendanceRate: 78, isActive: true },
  { id: "u10", mssv: "21110010", name: "Lý Thị Mai", email: "mai.lt@eiu.edu.vn", avatar: "LM", className: "Computer Networks", classId: "NW302", faceRegistered: true, attendanceRate: 100, isActive: true },
  { id: "u11", mssv: "21110011", name: "Trương Hoàng Sơn", email: "son.th@eiu.edu.vn", avatar: "TS", className: "Computer Networks", classId: "NW302", faceRegistered: true, attendanceRate: 90, isActive: true },
  { id: "u12", mssv: "21110012", name: "Đặng Thị Lan", email: "lan.dt@eiu.edu.vn", avatar: "DL", className: "Web Programming", classId: "WP301", faceRegistered: true, attendanceRate: 82, isActive: true, faceDeleteRequested: true },
];

export const CLASS_OPTIONS = [
  { value: 'all', label: 'Tất cả lớp', labelEn: 'All Classes' },
  { value: 'WP301', label: 'WP301 - Web Programming', labelEn: 'WP301 - Web Programming' },
  { value: 'SE201', label: 'SE201 - Software Engineering', labelEn: 'SE201 - Software Engineering' },
  { value: 'DB301', label: 'DB301 - Database Systems', labelEn: 'DB301 - Database Systems' },
  { value: 'AI405', label: 'AI405 - Artificial Intelligence', labelEn: 'AI405 - Artificial Intelligence' },
  { value: 'NW302', label: 'NW302 - Computer Networks', labelEn: 'NW302 - Computer Networks' },
];
