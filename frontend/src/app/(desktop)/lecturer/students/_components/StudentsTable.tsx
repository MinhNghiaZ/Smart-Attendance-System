"use client";
import { PiPencilSimple, PiCheckCircle, PiXCircle, PiClock } from 'react-icons/pi';
import clsx from 'clsx';
import type { LecturerStudent } from '../_types';
import { useLanguage } from '@/context/LanguageContext';

interface Props {
  students: LecturerStudent[];
  onEditStudent: (student: LecturerStudent) => void;
}

export default function StudentsTable({ students, onEditStudent }: Props) {
  const { language } = useLanguage();

  const getAttendanceColor = (rate: number) => {
    if (rate >= 90) return 'text-emerald-600';
    if (rate >= 80) return 'text-amber-600';
    return 'text-red-500';
  };

  return (
    <div className="bg-surface-card rounded-2xl border border-surface-border trans-color animate-fade-in-up overflow-hidden flex-1 flex flex-col min-h-0">
      <div className="overflow-auto custom-scrollbar flex-1">
        <table className="w-full relative">
          <thead className="sticky top-0 z-10 bg-surface-input">
            <tr className="border-b border-surface-border">
              <th className="text-left px-5 py-4 text-[11px] uppercase tracking-wider font-semibold text-text-muted">{language === 'vi' ? 'MSSV' : 'ID'}</th>
              <th className="text-left px-5 py-4 text-[11px] uppercase tracking-wider font-semibold text-text-muted">{language === 'vi' ? 'Sinh viên' : 'Student'}</th>
              <th className="text-left px-5 py-4 text-[11px] uppercase tracking-wider font-semibold text-text-muted">{language === 'vi' ? 'Lớp' : 'Class'}</th>
              <th className="text-left px-5 py-4 text-[11px] uppercase tracking-wider font-semibold text-text-muted">{language === 'vi' ? 'Face Data' : 'Face Data'}</th>
              <th className="text-left px-5 py-4 text-[11px] uppercase tracking-wider font-semibold text-text-muted">{language === 'vi' ? 'Chuyên cần' : 'Attendance'}</th>
              <th className="text-left px-5 py-4 text-[11px] uppercase tracking-wider font-semibold text-text-muted">{language === 'vi' ? 'Trạng thái' : 'Status'}</th>
              <th className="text-right px-5 py-4 text-[11px] uppercase tracking-wider font-semibold text-text-muted">{language === 'vi' ? 'Thao tác' : 'Actions'}</th>
            </tr>
          </thead>
          <tbody>
            {students.map((student, idx) => (
              <tr key={student.id} className={clsx(
                "trans-color hover:bg-surface-card-hover",
                idx < students.length - 1 && "border-b border-surface-border/50"
              )}>
                <td className="px-5 py-3.5">
                  <span className="text-xs font-mono font-semibold text-text-muted">{student.mssv}</span>
                </td>
                <td className="px-5 py-3.5">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0"
                         style={{ background: student.isActive ? 'linear-gradient(135deg, #0d9488, #0f766e)' : 'linear-gradient(135deg, #9ca3af, #6b7280)' }}>
                      {student.avatar}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-text-primary">{student.name}</p>
                      <p className="text-[11px] text-text-muted">{student.email}</p>
                    </div>
                  </div>
                </td>
                <td className="px-5 py-3.5">
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-teal-500/10 text-teal-600 border border-teal-500/20">
                    {student.classId}
                  </span>
                </td>
                <td className="px-5 py-3.5">
                  {student.faceDeleteRequested ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-500/10 text-amber-600 border border-amber-500/20">
                      <PiClock size={10} />
                      {language === 'vi' ? 'Chờ xóa' : 'Pending delete'}
                    </span>
                  ) : student.faceRegistered ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                      <PiCheckCircle size={10} />
                      {language === 'vi' ? 'Đã đăng ký' : 'Registered'}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-red-500/10 text-red-500 border border-red-500/20">
                      <PiXCircle size={10} />
                      {language === 'vi' ? 'Chưa đăng ký' : 'Not registered'}
                    </span>
                  )}
                </td>
                <td className="px-5 py-3.5">
                  <div className="flex items-center gap-2">
                    <span className={clsx("text-sm font-bold", getAttendanceColor(student.attendanceRate))}>
                      {student.attendanceRate}%
                    </span>
                    <div className="w-14 h-1.5 bg-surface-border rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${student.attendanceRate}%`,
                          background: student.attendanceRate >= 90 ? '#10b981' : student.attendanceRate >= 80 ? '#f59e0b' : '#ef4444',
                        }}
                      />
                    </div>
                  </div>
                </td>
                <td className="px-5 py-3.5">
                  <span className={clsx(
                    "inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[10px] font-semibold whitespace-nowrap trans-all hover:-translate-y-0.5",
                    student.isActive
                      ? "bg-emerald-600 text-white shadow-sm shadow-emerald-200/50"
                      : "bg-slate-500 text-white shadow-sm shadow-slate-200/50"
                  )}>
                    {student.isActive && <span className="w-1.5 h-1.5 rounded-full bg-white/80 animate-pulse"></span>}
                    {student.isActive ? (language === 'vi' ? 'Hoạt động' : 'Active') : (language === 'vi' ? 'Khóa' : 'Locked')}
                  </span>
                </td>
                <td className="px-5 py-3.5 text-right">
                  <button
                    onClick={() => onEditStudent(student)}
                    className="p-2 rounded-xl text-text-muted hover:text-teal-600 hover:bg-teal-500/10 trans-all"
                    title={language === 'vi' ? 'Chỉnh sửa' : 'Edit'}
                  >
                    <PiPencilSimple size={16} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
