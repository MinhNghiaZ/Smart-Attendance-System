import type { User, ActivityLog } from '../_types';

export function daysAgo(dateStr: string): string {
  const diff = Math.floor((Date.now() - new Date(dateStr).getTime()) / 86400000);
  if (diff === 0) return "Hôm nay";
  if (diff === 1) return "Hôm qua";
  return `${diff} ngày trước`;
}

export function faceStatus(current: number, required: number) {
  const pct = Math.round((current / required) * 100);
  if (pct >= 100) return { label: "Đầy đủ", color: "text-sp-present", bg: "bg-sp-present/10" };
  if (pct >= 50) return { label: `${current}/${required}`, color: "text-sp-late", bg: "bg-sp-late/10" };
  return { label: current === 0 ? "Chưa có" : `${current}/${required}`, color: "text-sp-absent", bg: "bg-sp-absent/10" };
}

export const ALL_SUBJECTS = ["SE101","DB201","NW302","AI405","MAD301","IS201"];

export const SUBJECT_NAMES: Record<string, string> = {
  SE101: "Software Engineering",
  DB201: "Database Systems",
  NW302: "Computer Networking",
  AI405: "Artificial Intelligence",
  MAD301: "Mobile App Development",
  IS201: "Information Security",
};

function generateStudentLogs(userId: string): ActivityLog[] {
  return [
    { id: `${userId}-L1`, action: "Đăng nhập", detail: "Đăng nhập từ Chrome, Windows 11", timestamp: "2026-05-12T08:30:00", type: "login" },
    { id: `${userId}-L2`, action: "Điểm danh", detail: "Có mặt buổi SE101 - Phòng A201", timestamp: "2026-05-12T09:05:00", type: "attendance" },
    { id: `${userId}-L3`, action: "Cập nhật Face Data", detail: "Upload thêm 3 ảnh nhận diện", timestamp: "2026-05-11T14:20:00", type: "face" },
    { id: `${userId}-L4`, action: "Điểm danh", detail: "Có mặt buổi DB201 - Phòng B105", timestamp: "2026-05-11T10:00:00", type: "attendance" },
    { id: `${userId}-L5`, action: "Đăng ký môn", detail: "Đăng ký môn AI405 - Artificial Intelligence", timestamp: "2026-05-10T08:00:00", type: "enrollment" },
    { id: `${userId}-L6`, action: "Đăng nhập", detail: "Đăng nhập từ Safari, iPhone 15", timestamp: "2026-05-10T07:45:00", type: "login" },
    { id: `${userId}-L7`, action: "Điểm danh", detail: "Vắng buổi NW302 - Phòng C302 (không phép)", timestamp: "2026-05-09T13:00:00", type: "attendance" },
    { id: `${userId}-L8`, action: "Thay đổi mật khẩu", detail: "Mật khẩu đã được thay đổi thành công", timestamp: "2026-05-08T16:30:00", type: "system" },
  ];
}

function generateLecturerLogs(userId: string): ActivityLog[] {
  return [
    { id: `${userId}-L1`, action: "Đăng nhập", detail: "Đăng nhập từ Chrome, Windows 11", timestamp: "2026-05-12T07:30:00", type: "login" },
    { id: `${userId}-L2`, action: "Mở điểm danh", detail: "Khởi tạo phiên điểm danh SE101 - Phòng A201", timestamp: "2026-05-12T09:00:00", type: "attendance" },
    { id: `${userId}-L3`, action: "Đóng điểm danh", detail: "Kết thúc phiên SE101: 28/30 SV có mặt", timestamp: "2026-05-12T09:15:00", type: "attendance" },
    { id: `${userId}-L4`, action: "Phân công môn", detail: "Được phân công môn AI405", timestamp: "2026-05-10T10:00:00", type: "enrollment" },
    { id: `${userId}-L5`, action: "Xuất báo cáo", detail: "Xuất báo cáo chuyên cần SE101 tuần 10", timestamp: "2026-05-09T15:00:00", type: "system" },
    { id: `${userId}-L6`, action: "Đăng nhập", detail: "Đăng nhập từ Firefox, macOS", timestamp: "2026-05-09T08:00:00", type: "login" },
  ];
}

export const MOCK_USERS: User[] = [
  {
    id: "U001", name: "Nguyễn Văn Anh", mssv: "20201111", email: "anh.nv@eiu.edu.vn",
    role: "student", status: "active", faceImages: 15, faceRequired: 15, attendanceRate: 92,
    enrolledSubjects: ["SE101","DB201","AI405"], lastActive: "2026-05-12",
    avatar: "https://i.pravatar.cc/150?u=U001",
    subjectAttendance: [
      { code: "SE101", name: "Software Engineering",   present: 13, absent: 2,  total: 15, note: "" },
      { code: "DB201", name: "Database Systems",       present: 11, absent: 1,  total: 12, note: "Vắng buổi kiểm tra giữa kỳ" },
      { code: "AI405", name: "Artificial Intelligence", present: 9,  absent: 1,  total: 10, note: "" },
    ],
    activityLogs: generateStudentLogs("U001"),
  },
  {
    id: "U002", name: "Trần Thị Bình", mssv: "20202222", email: "binh.tt@eiu.edu.vn",
    role: "student", status: "active", faceImages: 10, faceRequired: 15, attendanceRate: 78,
    enrolledSubjects: ["SE101","NW302"], lastActive: "2026-05-11",
    avatar: "https://i.pravatar.cc/150?u=U002",
    subjectAttendance: [
      { code: "SE101", name: "Software Engineering",  present: 10, absent: 5, total: 15, note: "Thường xuyên đi trễ" },
      { code: "NW302", name: "Computer Networking",   present: 8,  absent: 2, total: 10, note: "" },
    ],
    activityLogs: generateStudentLogs("U002"),
  },
  {
    id: "U003", name: "Lê Văn Cường", mssv: "20203333", email: "cuong.lv@eiu.edu.vn",
    role: "student", status: "disabled", faceImages: 0, faceRequired: 15, attendanceRate: 15,
    enrolledSubjects: ["AI405"], lastActive: "2026-04-20",
    avatar: "https://i.pravatar.cc/150?u=U003",
    subjectAttendance: [
      { code: "AI405", name: "Artificial Intelligence", present: 2, absent: 8, total: 10, note: "Nghỉ không phép nhiều lần, đã cảnh cáo" },
    ],
    activityLogs: generateStudentLogs("U003"),
  },
  {
    id: "U004", name: "Phạm Thu Dung", mssv: "20204444", email: "dung.pt@eiu.edu.vn",
    role: "student", status: "active", faceImages: 15, faceRequired: 15, attendanceRate: 98,
    enrolledSubjects: ["SE101","DB201","NW302","AI405"], lastActive: "2026-05-12",
    avatar: "https://i.pravatar.cc/150?u=U004",
    subjectAttendance: [
      { code: "SE101", name: "Software Engineering",   present: 15, absent: 0, total: 15, note: "" },
      { code: "DB201", name: "Database Systems",       present: 12, absent: 0, total: 12, note: "" },
      { code: "NW302", name: "Computer Networking",    present: 10, absent: 0, total: 10, note: "" },
      { code: "AI405", name: "Artificial Intelligence", present: 9,  absent: 1, total: 10, note: "Vắng 1 buổi có phép" },
    ],
    activityLogs: generateStudentLogs("U004"),
  },
  {
    id: "U005", name: "Hoàng Công Em", mssv: "20205555", email: "em.hc@eiu.edu.vn",
    role: "student", status: "active", faceImages: 5, faceRequired: 15, attendanceRate: 60,
    enrolledSubjects: ["SE101"], lastActive: "2026-05-10",
    avatar: "https://i.pravatar.cc/150?u=U005",
    subjectAttendance: [
      { code: "SE101", name: "Software Engineering", present: 9, absent: 6, total: 15, note: "Cần cải thiện chuyên cần" },
    ],
    activityLogs: generateStudentLogs("U005"),
  },
  {
    id: "U006", name: "Nguyễn Văn A", mssv: "GV001", email: "a.nv@eiu.edu.vn",
    role: "lecturer", status: "active", faceImages: 15, faceRequired: 15, attendanceRate: 100,
    enrolledSubjects: ["SE101"], assignedSubjects: ["SE101","AI405"], lastActive: "2026-05-12",
    avatar: "https://i.pravatar.cc/150?u=U006",
    activityLogs: generateLecturerLogs("U006"),
  },
  {
    id: "U007", name: "Trần Thị B", mssv: "GV002", email: "b.tt@eiu.edu.vn",
    role: "lecturer", status: "active", faceImages: 15, faceRequired: 15, attendanceRate: 100,
    enrolledSubjects: ["DB201"], assignedSubjects: ["DB201","NW302","MAD301"], lastActive: "2026-05-12",
    avatar: "https://i.pravatar.cc/150?u=U007",
    activityLogs: generateLecturerLogs("U007"),
  },
  {
    id: "U008", name: "No Name", mssv: "20206666", email: "nghia.tran@student.eiu.edu.vn",
    role: "student", status: "active", faceImages: 10, faceRequired: 15, attendanceRate: 85,
    enrolledSubjects: ["SE101","DB201"], lastActive: "2026-06-07",
    avatar: "https://i.pravatar.cc/150?u=U008",
    subjectAttendance: [
      { code: "SE101", name: "Software Engineering", present: 12, absent: 3, total: 15, note: "" },
      { code: "DB201", name: "Database Systems", present: 10, absent: 2, total: 12, note: "" },
    ],
    activityLogs: generateStudentLogs("U008"),
  },
  {
    id: "U009", name: "Hùng Đỗ", mssv: "20207777", email: "hung.donguyen.cit22@eiu.edu.vn",
    role: "student", status: "active", faceImages: 15, faceRequired: 15, attendanceRate: 100,
    enrolledSubjects: ["SE101","DB201","NW302","AI405"], lastActive: "2026-06-07",
    avatar: "https://i.pravatar.cc/150?u=U009",
    subjectAttendance: [
      { code: "SE101", name: "Software Engineering", present: 15, absent: 0, total: 15, note: "" },
      { code: "DB201", name: "Database Systems", present: 12, absent: 0, total: 12, note: "" },
      { code: "NW302", name: "Computer Networking", present: 10, absent: 0, total: 10, note: "" },
      { code: "AI405", name: "Artificial Intelligence", present: 10, absent: 0, total: 10, note: "" },
    ],
    activityLogs: generateStudentLogs("U009"),
  },
];
