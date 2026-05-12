import type { ClassListItem } from '../_types';

export const ALL_CLASSES: ClassListItem[] = [
  { id: "SE101", name: "Nhập môn Kỹ thuật Phần mềm", room: "A1-203", lecturer: "Nguyễn Văn A", attendance: "45/50", schedule: "Thứ 2, Thứ 4", time: "07:30 - 09:30", status: "ongoing", progress: 90 },
  { id: "NW302", name: "Mạng Máy tính", room: "B1-401", lecturer: "Lê Văn C", attendance: "38/40", schedule: "Thứ 3, Thứ 5", time: "07:30 - 09:30", status: "ongoing", progress: 95 },
  { id: "AI405", name: "Trí tuệ Nhân tạo", room: "C3-102", lecturer: "Phạm Văn D", attendance: "15/60", schedule: "Thứ 6", time: "07:30 - 11:45", status: "ongoing", progress: 25 },
  { id: "DB201", name: "Cơ sở Dữ liệu", room: "A2-105", lecturer: "Trần Thị B", attendance: "30/30", schedule: "Thứ 2, Thứ 6", time: "09:45 - 11:45", status: "upcoming", progress: 100 },
  { id: "MAD301", name: "Lập trình Di động", room: "C1-105", lecturer: "Đinh Văn E", attendance: "0/40", schedule: "Thứ 7", time: "13:00 - 15:00", status: "upcoming", progress: 0 },
  { id: "IS201", name: "Hệ thống Thông tin", room: "B2-202", lecturer: "Lê Thị F", attendance: "40/40", schedule: "Thứ 4, Thứ 7", time: "07:30 - 09:30", status: "finished", progress: 100 },
];

export function sortClasses(classes: ClassListItem[]): ClassListItem[] {
  const statusOrder: Record<string, number> = { ongoing: 0, upcoming: 1, finished: 2 };
  return [...classes].sort((a, b) => statusOrder[a.status] - statusOrder[b.status]);
}
