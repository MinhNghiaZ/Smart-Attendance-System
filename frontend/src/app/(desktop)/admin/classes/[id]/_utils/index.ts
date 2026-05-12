import type { Student } from '../_types';

export const MOCK_STUDENTS: Student[] = [
  { id: "SV001", name: "Nguyễn Văn Anh", mssv: "20201111", time: "07:35", status: "Present", confidence: "98.5%", method: "Tự điểm danh (AI)", img: "https://i.pravatar.cc/150?u=SV001" },
  { id: "SV002", name: "Trần Thị Bình", mssv: "20202222", time: "07:45", status: "Late", confidence: "95.2%", method: "Thủ công", img: "https://i.pravatar.cc/150?u=SV002" },
  { id: "SV003", name: "Lê Văn Cường", mssv: "20203333", time: "--:--", status: "Absent", confidence: "0.0%", method: "Chưa điểm danh", img: "https://i.pravatar.cc/150?u=SV003" },
  { id: "SV004", name: "Phạm Thu Dung", mssv: "20204444", time: "07:20", status: "Present", confidence: "99.1%", method: "Tự điểm danh (AI)", img: "https://i.pravatar.cc/150?u=SV004" },
  { id: "SV005", name: "Hoàng Công Em", mssv: "20205555", time: "--:--", status: "Absent", confidence: "0.0%", method: "Chưa điểm danh", img: "https://i.pravatar.cc/150?u=SV005" },
];
