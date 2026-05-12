import type { User } from '../_types';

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

export const MOCK_USERS: User[] = [
  { id: "U001", name: "Nguyễn Văn Anh",   mssv: "20201111", email: "anh.nv@eiu.edu.vn",   role: "student",  status: "active",   faceImages: 15, faceRequired: 15, attendanceRate: 92, enrolledSubjects: ["SE101","DB201","AI405"], lastActive: "2026-05-12", avatar: "https://i.pravatar.cc/150?u=U001" },
  { id: "U002", name: "Trần Thị Bình",    mssv: "20202222", email: "binh.tt@eiu.edu.vn",   role: "student",  status: "active",   faceImages: 10, faceRequired: 15, attendanceRate: 78, enrolledSubjects: ["SE101","NW302"],        lastActive: "2026-05-11", avatar: "https://i.pravatar.cc/150?u=U002" },
  { id: "U003", name: "Lê Văn Cường",     mssv: "20203333", email: "cuong.lv@eiu.edu.vn",  role: "student",  status: "disabled", faceImages: 0,  faceRequired: 15, attendanceRate: 15, enrolledSubjects: ["AI405"],                lastActive: "2026-04-20", avatar: "https://i.pravatar.cc/150?u=U003" },
  { id: "U004", name: "Phạm Thu Dung",    mssv: "20204444", email: "dung.pt@eiu.edu.vn",   role: "student",  status: "active",   faceImages: 15, faceRequired: 15, attendanceRate: 98, enrolledSubjects: ["SE101","DB201","NW302","AI405"], lastActive: "2026-05-12", avatar: "https://i.pravatar.cc/150?u=U004" },
  { id: "U005", name: "Hoàng Công Em",    mssv: "20205555", email: "em.hc@eiu.edu.vn",     role: "student",  status: "active",   faceImages: 5,  faceRequired: 15, attendanceRate: 60, enrolledSubjects: ["SE101"],                lastActive: "2026-05-10", avatar: "https://i.pravatar.cc/150?u=U005" },
  { id: "U006", name: "Nguyễn Văn A",     mssv: "GV001",    email: "a.nv@eiu.edu.vn",      role: "lecturer", status: "active",   faceImages: 15, faceRequired: 15, attendanceRate: 100,enrolledSubjects: ["SE101"],               lastActive: "2026-05-12", avatar: "https://i.pravatar.cc/150?u=U006" },
  { id: "U007", name: "Trần Thị B",       mssv: "GV002",    email: "b.tt@eiu.edu.vn",      role: "lecturer", status: "active",   faceImages: 15, faceRequired: 15, attendanceRate: 100,enrolledSubjects: ["DB201"],               lastActive: "2026-05-12", avatar: "https://i.pravatar.cc/150?u=U007" },
];
