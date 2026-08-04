"use client";
import clsx from 'clsx';
import { PiUsers, PiMagnifyingGlass } from 'react-icons/pi';
import type { SessionStudent, AttendanceStatus } from '../_types';
import { useLanguage } from '@/context/LanguageContext';

interface Props {
  students: SessionStudent[];
  attendance: Record<string, AttendanceStatus>;
  onStatusChange: (enrollmentId: string, status: AttendanceStatus) => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  totalStudents: number;
}

const STATUS_OPTIONS: { value: AttendanceStatus; labelVi: string; labelEn: string; color: string; glowColor: string }[] = [
  { value: 'present', labelVi: 'Có mặt', labelEn: 'Present', color: '#10b981', glowColor: 'rgba(16, 185, 129, 0.4)' },
  { value: 'late', labelVi: 'Đi trễ', labelEn: 'Late', color: '#f59e0b', glowColor: 'rgba(245, 158, 11, 0.4)' },
  { value: 'absent', labelVi: 'Vắng', labelEn: 'Absent', color: '#ef4444', glowColor: 'rgba(239, 68, 68, 0.4)' },
  { value: 'excused', labelVi: 'Có phép', labelEn: 'Excused', color: '#3b82f6', glowColor: 'rgba(59, 130, 246, 0.4)' },
];

export default function AttendanceTable({ students, attendance, onStatusChange, searchQuery, onSearchChange, totalStudents }: Props) {
  const { language } = useLanguage();

  const filteredStudents = students.filter((student) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      student.mssv.toLowerCase().includes(q) ||
      student.name.toLowerCase().includes(q) ||
      student.email.toLowerCase().includes(q)
    );
  });

  const getMethodLabel = (method: SessionStudent['method']) => {
    if (method === 'face_recognition') return 'AI';
    if (method === 'manual') return language === 'vi' ? 'Thủ công' : 'Manual';
    return '—';
  };

  const getMethodColor = (method: SessionStudent['method']) => {
    if (method === 'face_recognition') return 'bg-teal-500/10 text-teal-600 border-teal-500/20';
    if (method === 'manual') return 'bg-blue-500/10 text-blue-600 border-blue-500/20';
    return 'bg-surface-input text-text-muted border-surface-border';
  };

  return (
    <div className="bg-surface-card rounded-2xl border-2 border-surface-border shadow-sm trans-color overflow-hidden flex-1 flex flex-col min-h-0">
      {/* Table Header Bar */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-surface-border shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-500/15 flex items-center justify-center">
            <PiUsers size={20} className="text-emerald-600" />
          </div>
          <div className="flex items-center gap-2.5">
            <h3 className="font-heading text-[16px] font-extrabold text-text-primary">
              {language === 'vi' ? 'Danh sách sinh viên' : 'Student Attendance'}
            </h3>
            <span className="px-2.5 py-1 rounded-full text-[12px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
              {totalStudents} {language === 'vi' ? 'SV' : 'students'}
            </span>
          </div>
        </div>
        <div className="flex items-center bg-surface-bg rounded-xl px-3 py-2 border border-surface-border trans-all focus-within:border-emerald-400 focus-within:shadow-[0_0_0_3px_rgba(16,185,129,0.1)]">
          <PiMagnifyingGlass className="text-text-muted mr-2 shrink-0" size={16} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={language === 'vi' ? 'Tìm MSSV, tên...' : 'Search ID, name...'}
            className="bg-transparent border-none outline-none text-[13px] text-text-primary w-48 placeholder:text-text-muted"
          />
        </div>
      </div>

      {/* Scrollable Table */}
      <div className="overflow-auto custom-scrollbar flex-1">
        <table className="w-full relative">
          <thead className="sticky top-0 z-10 bg-surface-input shadow-[0_1px_3px_rgba(0,0,0,0.05)]">
            <tr className="border-b border-surface-border">
              <th className="text-center px-3 py-3.5 text-[11px] uppercase tracking-wider font-bold text-text-muted w-12">#</th>
              <th className="text-left px-4 py-3.5 text-[11px] uppercase tracking-wider font-bold text-text-muted">{language === 'vi' ? 'MSSV' : 'ID'}</th>
              <th className="text-left px-4 py-3.5 text-[11px] uppercase tracking-wider font-bold text-text-muted">{language === 'vi' ? 'Sinh viên' : 'Student'}</th>
              <th className="text-left px-4 py-3.5 text-[11px] uppercase tracking-wider font-bold text-text-muted">{language === 'vi' ? 'Thiết bị' : 'Device'}</th>
              <th className="text-left px-4 py-3.5 text-[11px] uppercase tracking-wider font-bold text-text-muted">{language === 'vi' ? 'Giờ' : 'Time'}</th>
              <th className="text-left px-4 py-3.5 text-[11px] uppercase tracking-wider font-bold text-text-muted">{language === 'vi' ? 'Phương thức' : 'Method'}</th>
              <th className="text-center px-4 py-3.5 text-[11px] uppercase tracking-wider font-bold text-text-muted">{language === 'vi' ? 'Điểm danh' : 'Attendance'}</th>
            </tr>
          </thead>
          <tbody>
            {filteredStudents.map((student, idx) => {
              const currentStatus = attendance[student.enrollmentId] || student.status;
              return (
                <tr key={student.enrollmentId} className={clsx(
                  "trans-color hover:bg-emerald-50/50 dark:hover:bg-emerald-500/5",
                  idx < filteredStudents.length - 1 && "border-b border-surface-border/40",
                  idx % 2 === 1 && "bg-surface-input/40"
                )}>
                  <td className="text-center px-3 py-4">
                    <span className="text-[12px] font-bold text-text-muted/60">{idx + 1}</span>
                  </td>
                  <td className="px-4 py-4">
                    <span className="text-[13px] font-mono font-bold text-text-muted">{student.mssv}</span>
                  </td>
                  <td className="px-4 py-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full flex items-center justify-center text-white text-[14px] font-extrabold flex-shrink-0 shadow-md"
                           style={{ background: 'linear-gradient(135deg, #0d9488, #0f766e)' }}>
                        {student.avatar}
                      </div>
                      <div>
                        <p className="text-[14px] font-bold text-text-primary">{student.name}</p>
                        <p className="text-[12px] font-medium text-text-muted">{student.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-4">
                    <span className="text-[13px] font-medium text-text-secondary">{student.device}</span>
                  </td>
                  <td className="px-4 py-4">
                    <span className="text-[13px] font-bold text-text-secondary">
                      {student.checkinTime || '—'}
                    </span>
                  </td>
                  <td className="px-4 py-4">
                    <span className={clsx(
                      "px-2.5 py-1 rounded-md text-[11px] font-bold border",
                      getMethodColor(student.method)
                    )}>
                      {getMethodLabel(student.method)}
                    </span>
                  </td>
                  <td className="px-4 py-4">
                    <div className="flex items-center justify-center gap-1.5">
                      {STATUS_OPTIONS.map((opt) => {
                        const isActive = currentStatus === opt.value;
                        return (
                          <button
                            key={opt.value}
                            onClick={() => onStatusChange(student.enrollmentId, opt.value)}
                            className={clsx(
                              "px-3 py-1.5 rounded-[10px] text-[11px] font-extrabold trans-all cursor-pointer border",
                              isActive
                                ? "text-white scale-105"
                                : "bg-surface-input text-text-muted border-surface-border hover:scale-105"
                            )}
                            style={isActive ? {
                              background: opt.color,
                              borderColor: opt.color,
                              boxShadow: `0 0 12px ${opt.glowColor}`,
                            } : undefined}
                          >
                            {language === 'vi' ? opt.labelVi : opt.labelEn}
                          </button>
                        );
                      })}
                    </div>
                  </td>
                </tr>
              );
            })}
            {filteredStudents.length === 0 && (
              <tr>
                <td colSpan={7} className="text-center py-12 text-text-muted text-[14px]">
                  {language === 'vi' ? 'Không tìm thấy sinh viên' : 'No students found'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
