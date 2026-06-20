import { PiUsers, PiGraduationCap, PiCheckCircle, PiClock } from 'react-icons/pi';
import type { LecturerStatCard, TodayClassItem } from '../_types';

export const LECTURER_STATS: LecturerStatCard[] = [
  { title: "Lớp Phụ Trách", value: "6", icon: PiGraduationCap, gradient: "linear-gradient(135deg, #0d9488, #0f766e)", shadowColor: "rgba(13, 148, 136, 0.3)" },
  { title: "Sinh Viên", value: "186", icon: PiUsers, gradient: "linear-gradient(135deg, #3b82f6, #2563eb)", shadowColor: "rgba(59, 130, 246, 0.3)" },
  { title: "Tỷ lệ Chuyên Cần", value: "91%", icon: PiCheckCircle, gradient: "linear-gradient(135deg, #10b981, #059669)", shadowColor: "rgba(16, 185, 129, 0.3)" },
  { title: "Buổi Dạy Hôm Nay", value: "3", icon: PiClock, gradient: "linear-gradient(135deg, #f59e0b, #d97706)", shadowColor: "rgba(245, 158, 11, 0.3)" },
];

export const TODAY_CLASSES: TodayClassItem[] = [
  { id: "WP301", name: "Web Programming", room: "A3-201", time: "07:30 - 09:30", attendance: "28/32", status: "ongoing", progress: 88, sessionId: "sess-001" },
  { id: "SE201", name: "Software Engineering", room: "A2-105", time: "09:45 - 11:45", attendance: "0/30", status: "upcoming", progress: 0, sessionId: "sess-002" },
  { id: "DB301", name: "Database Systems", room: "B1-401", time: "13:30 - 15:30", attendance: "0/25", status: "upcoming", progress: 0, sessionId: "sess-003" },
];
