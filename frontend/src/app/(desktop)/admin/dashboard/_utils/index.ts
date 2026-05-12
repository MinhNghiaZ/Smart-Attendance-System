import { LuUsersRound, LuGraduationCap, LuCircleCheck, LuClock } from 'react-icons/lu';
import type { StatCard, ClassItem } from '../_types';

export const STATS: StatCard[] = [
  { title: "Tổng Lớp Học", value: "24", icon: LuGraduationCap, gradient: "linear-gradient(135deg, #6366f1, #4f46e5)", shadowColor: "rgba(99, 102, 241, 0.3)" },
  { title: "Sinh Viên", value: "1,254", icon: LuUsersRound, gradient: "linear-gradient(135deg, #3b82f6, #2563eb)", shadowColor: "rgba(59, 130, 246, 0.3)" },
  { title: "Tỷ lệ Chuyên Cần", value: "85%", icon: LuCircleCheck, gradient: "linear-gradient(135deg, #10b981, #059669)", shadowColor: "rgba(16, 185, 129, 0.3)" },
  { title: "Ca Đang Diễn Ra", value: "5", icon: LuClock, gradient: "linear-gradient(135deg, #f59e0b, #d97706)", shadowColor: "rgba(245, 158, 11, 0.3)" },
];

export const ACTIVE_CLASSES: ClassItem[] = [
  { id: "SE101", name: "Nhập môn Kỹ thuật Phần mềm", room: "A1-203", lecturer: "Nguyễn Văn A", attendance: "45/50", schedule: "Thứ 2, Thứ 4", time: "07:30 - 09:30", status: "ongoing", progress: 90 },
  { id: "DB201", name: "Cơ sở Dữ liệu", room: "A2-105", lecturer: "Trần Thị B", attendance: "30/30", schedule: "Thứ 2, Thứ 6", time: "09:45 - 11:45", status: "upcoming", progress: 100 },
  { id: "NW302", name: "Mạng Máy tính", room: "B1-401", lecturer: "Lê Văn C", attendance: "38/40", schedule: "Thứ 3, Thứ 5", time: "07:30 - 09:30", status: "ongoing", progress: 95 },
  { id: "AI405", name: "Trí tuệ Nhân tạo", room: "C3-102", lecturer: "Phạm Văn D", attendance: "15/60", schedule: "Thứ 6", time: "07:30 - 11:45", status: "ongoing", progress: 25 },
];
