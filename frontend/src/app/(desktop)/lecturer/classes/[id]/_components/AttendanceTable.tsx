"use client";
import clsx from 'clsx';
import type { SessionStudent, AttendanceStatus } from '../_types';
import { useLanguage } from '@/context/LanguageContext';

interface Props {
  students: SessionStudent[];
  attendance: Record<string, AttendanceStatus>;
  onStatusChange: (enrollmentId: string, status: AttendanceStatus) => void;
}

const STATUS_OPTIONS: { value: AttendanceStatus; labelVi: string; labelEn: string; color: string; glowColor: string }[] = [
  { value: 'present', labelVi: 'Có mặt', labelEn: 'Present', color: '#10b981', glowColor: 'rgba(16, 185, 129, 0.4)' },
  { value: 'late', labelVi: 'Đi trễ', labelEn: 'Late', color: '#f59e0b', glowColor: 'rgba(245, 158, 11, 0.4)' },
  { value: 'absent', labelVi: 'Vắng', labelEn: 'Absent', color: '#ef4444', glowColor: 'rgba(239, 68, 68, 0.4)' },
  { value: 'excused', labelVi: 'Có phép', labelEn: 'Excused', color: '#3b82f6', glowColor: 'rgba(59, 130, 246, 0.4)' },
];

export default function AttendanceTable({ students, attendance, onStatusChange }: Props) {
  const { language } = useLanguage();

  const getMethodLabel = (method: SessionStudent['method']) => {
    if (method === 'face_recognition') return language === 'vi' ? 'AI' : 'AI';
    if (method === 'manual') return language === 'vi' ? 'Thủ công' : 'Manual';
    return '—';
  };

  const getMethodColor = (method: SessionStudent['method']) => {
    if (method === 'face_recognition') return 'bg-teal-500/10 text-teal-600 border-teal-500/20';
    if (method === 'manual') return 'bg-blue-500/10 text-blue-600 border-blue-500/20';
    return 'bg-gray-500/10 text-gray-400 border-gray-500/20';
  };

  return (
    <div className="bg-surface-card rounded-[20px] border border-surface-border trans-color overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-surface-border">
              <th className="text-left px-5 py-3.5 text-[11px] uppercase tracking-wider font-semibold text-text-muted">{language === 'vi' ? 'MSSV' : 'ID'}</th>
              <th className="text-left px-5 py-3.5 text-[11px] uppercase tracking-wider font-semibold text-text-muted">{language === 'vi' ? 'Sinh viên' : 'Student'}</th>
              <th className="text-left px-5 py-3.5 text-[11px] uppercase tracking-wider font-semibold text-text-muted">{language === 'vi' ? 'Thiết bị' : 'Device'}</th>
              <th className="text-left px-5 py-3.5 text-[11px] uppercase tracking-wider font-semibold text-text-muted">{language === 'vi' ? 'Giờ' : 'Time'}</th>
              <th className="text-left px-5 py-3.5 text-[11px] uppercase tracking-wider font-semibold text-text-muted">{language === 'vi' ? 'Phương thức' : 'Method'}</th>
              <th className="text-center px-5 py-3.5 text-[11px] uppercase tracking-wider font-semibold text-text-muted">{language === 'vi' ? 'Điểm danh' : 'Attendance'}</th>
            </tr>
          </thead>
          <tbody>
            {students.map((student, idx) => {
              const currentStatus = attendance[student.enrollmentId] || student.status;
              return (
                <tr key={student.enrollmentId} className={clsx(
                  "trans-color hover:bg-surface-card-hover",
                  idx < students.length - 1 && "border-b border-surface-border/50"
                )}>
                  <td className="px-5 py-3.5">
                    <span className="text-xs font-mono font-semibold text-text-muted">{student.mssv}</span>
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0"
                           style={{ background: 'linear-gradient(135deg, #0d9488, #0f766e)' }}>
                        {student.avatar}
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-text-primary">{student.name}</p>
                        <p className="text-[11px] text-text-muted">{student.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-3.5">
                    <span className="text-xs text-text-secondary">{student.device}</span>
                  </td>
                  <td className="px-5 py-3.5">
                    <span className="text-xs font-semibold text-text-secondary">
                      {student.checkinTime || '—'}
                    </span>
                  </td>
                  <td className="px-5 py-3.5">
                    <span className={clsx(
                      "px-2 py-0.5 rounded-md text-[10px] font-semibold border",
                      getMethodColor(student.method)
                    )}>
                      {getMethodLabel(student.method)}
                    </span>
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="flex items-center justify-center gap-1.5">
                      {STATUS_OPTIONS.map((opt) => {
                        const isActive = currentStatus === opt.value;
                        return (
                          <button
                            key={opt.value}
                            onClick={() => onStatusChange(student.enrollmentId, opt.value)}
                            className={clsx(
                              "px-2.5 py-1 rounded-lg text-[10px] font-bold trans-all cursor-pointer border",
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
          </tbody>
        </table>
      </div>
    </div>
  );
}
