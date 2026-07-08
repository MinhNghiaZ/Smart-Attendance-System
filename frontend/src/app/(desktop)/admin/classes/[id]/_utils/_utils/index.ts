import type { ClassSession, SessionStudent } from '../_types';

export const MOCK_SESSIONS: ClassSession[] = [
  { sessionId: "sess-001", date: "2026-06-12", dayOfWeek: "Thứ 5", startTime: "07:30", endTime: "09:30", room: "A3-201", presentCount: 28, lateCount: 2, absentCount: 2, totalStudents: 32 },
  { sessionId: "sess-002", date: "2026-06-10", dayOfWeek: "Thứ 3", startTime: "07:30", endTime: "09:30", room: "A3-201", presentCount: 30, lateCount: 1, absentCount: 1, totalStudents: 32 },
  { sessionId: "sess-003", date: "2026-06-05", dayOfWeek: "Thứ 5", startTime: "07:30", endTime: "09:30", room: "A3-201", presentCount: 29, lateCount: 0, absentCount: 3, totalStudents: 32 },
  { sessionId: "sess-004", date: "2026-06-03", dayOfWeek: "Thứ 3", startTime: "07:30", endTime: "09:30", room: "A3-201", presentCount: 31, lateCount: 1, absentCount: 0, totalStudents: 32 },
  { sessionId: "sess-005", date: "2026-05-29", dayOfWeek: "Thứ 5", startTime: "07:30", endTime: "09:30", room: "A3-201", presentCount: 27, lateCount: 3, absentCount: 2, totalStudents: 32 },
];

export const MOCK_SESSION_STUDENTS: SessionStudent[] = [
  { enrollmentId: "e1", mssv: "21110001", name: "Nguyễn Văn An", email: "an.nv@eiu.edu.vn", avatar: "NA", device: "iPhone 15", checkinTime: "07:32", method: "face_recognition", status: "present" },
  { enrollmentId: "e2", mssv: "21110002", name: "Trần Thị Bích", email: "bich.tt@eiu.edu.vn", avatar: "TB", device: "Samsung S24", checkinTime: "07:28", method: "face_recognition", status: "present" },
  { enrollmentId: "e3", mssv: "21110003", name: "Lê Minh Châu", email: "chau.lm@eiu.edu.vn", avatar: "LC", device: "Pixel 8", checkinTime: "07:45", method: "face_recognition", status: "late" },
  { enrollmentId: "e4", mssv: "21110004", name: "Phạm Đức Dũng", email: "dung.pd@eiu.edu.vn", avatar: "PD", device: "—", checkinTime: null, method: null, status: "absent" },
  { enrollmentId: "e5", mssv: "21110005", name: "Hoàng Thị Vy", email: "vy.ht@eiu.edu.vn", avatar: "HV", device: "iPhone 14", checkinTime: "07:30", method: "face_recognition", status: "present" },
  { enrollmentId: "e6", mssv: "21110006", name: "Võ Quốc Phong", email: "phong.vq@eiu.edu.vn", avatar: "VP", device: "Xiaomi 14", checkinTime: "07:35", method: "face_recognition", status: "present" },
  { enrollmentId: "e7", mssv: "21110007", name: "Ngô Thanh Tâm", email: "tam.nt@eiu.edu.vn", avatar: "NT", device: "—", checkinTime: null, method: null, status: "pending" },
  { enrollmentId: "e8", mssv: "21110008", name: "Đỗ Hồng Hạnh", email: "hanh.dh@eiu.edu.vn", avatar: "DH", device: "iPhone 15 Pro", checkinTime: "07:31", method: "face_recognition", status: "present" },
  { enrollmentId: "e9", mssv: "21110009", name: "Bùi Anh Tuấn", email: "tuan.ba@eiu.edu.vn", avatar: "BT", device: "Samsung A54", checkinTime: "07:50", method: "manual", status: "late" },
  { enrollmentId: "e10", mssv: "21110010", name: "Lý Thị Mai", email: "mai.lt@eiu.edu.vn", avatar: "LM", device: "OPPO Reno", checkinTime: "07:29", method: "face_recognition", status: "present" },
];

export const CLASS_INFO = {
  id: "WP301",
  name: "Web Programming",
  subject: "CS301",
  room: "A3-201",
  schedule: "Thứ 3, Thứ 5",
  time: "07:30 - 09:30",
  semester: "2025-2026 HK2",
  enrollmentCount: 32,
  attendanceRate: 91,
};
