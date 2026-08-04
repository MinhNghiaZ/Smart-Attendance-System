"use client";
import { PiClock, PiMapPin, PiUsers, PiCaretRight } from 'react-icons/pi';
import clsx from 'clsx';
import Link from 'next/link';
import type { LecturerClassItem } from '../_types';
import { useLanguage } from '@/context/LanguageContext';

interface Props {
  classes: LecturerClassItem[];
}

export default function AssignedClassesTable({ classes }: Props) {
  const { language } = useLanguage();

  const getAttendanceColor = (rate: number) => {
    if (rate >= 90) return 'text-emerald-600';
    if (rate >= 80) return 'text-amber-600';
    return 'text-red-500';
  };

  const getAttendanceBg = (rate: number) => {
    if (rate >= 90) return 'bg-emerald-500';
    if (rate >= 80) return 'bg-amber-500';
    return 'bg-red-500';
  };

  return (
    <div className="bg-surface-card rounded-2xl border border-surface-border trans-color animate-fade-in-up overflow-hidden flex-1 flex flex-col min-h-0">
      <div className="overflow-auto custom-scrollbar flex-1">
        <table className="w-full relative">
          <thead className="sticky top-0 z-10 bg-surface-input">
            <tr className="border-b border-surface-border">
              <th className="text-left px-6 py-4 text-[11px] uppercase tracking-wider font-semibold text-text-muted">{language === 'vi' ? 'Mã Lớp' : 'Class ID'}</th>
              <th className="text-left px-6 py-4 text-[11px] uppercase tracking-wider font-semibold text-text-muted">{language === 'vi' ? 'Tên Môn' : 'Subject'}</th>
              <th className="text-left px-6 py-4 text-[11px] uppercase tracking-wider font-semibold text-text-muted">{language === 'vi' ? 'Phòng' : 'Room'}</th>
              <th className="text-left px-6 py-4 text-[11px] uppercase tracking-wider font-semibold text-text-muted">{language === 'vi' ? 'Lịch Học' : 'Schedule'}</th>
              <th className="text-left px-6 py-4 text-[11px] uppercase tracking-wider font-semibold text-text-muted">{language === 'vi' ? 'Sĩ Số' : 'Enrollment'}</th>
              <th className="text-left px-6 py-4 text-[11px] uppercase tracking-wider font-semibold text-text-muted">{language === 'vi' ? 'Chuyên Cần' : 'Attendance'}</th>
              <th className="text-left px-6 py-4 text-[11px] uppercase tracking-wider font-semibold text-text-muted">{language === 'vi' ? 'Trạng Thái' : 'Status'}</th>
              <th className="text-right px-6 py-4 text-[11px] uppercase tracking-wider font-semibold text-text-muted"></th>
            </tr>
          </thead>
          <tbody>
            {classes.map((cls, idx) => (
              <tr key={cls.id} className={clsx(
                "trans-color hover:bg-surface-card-hover group cursor-pointer",
                idx < classes.length - 1 && "border-b border-surface-border/50"
              )}>
                <td className="px-6 py-4">
                  <span className="font-bold text-sm" style={{ color: '#0d9488' }}>{cls.id}</span>
                </td>
                <td className="px-6 py-4">
                  <p className="text-sm font-semibold text-text-primary">{cls.name}</p>
                  <p className="text-[11px] text-text-muted mt-0.5">{cls.semester}</p>
                </td>
                <td className="px-6 py-4">
                  <div className="flex items-center gap-1.5 text-sm text-text-secondary">
                    <PiMapPin size={14} className="text-text-muted" />
                    {cls.room}
                  </div>
                </td>
                <td className="px-6 py-4">
                  <div className="text-sm text-text-secondary">
                    <div className="flex items-center gap-1.5">
                      <PiClock size={14} className="text-text-muted" />
                      {cls.time}
                    </div>
                    <p className="text-[11px] text-text-muted mt-0.5">{cls.schedule}</p>
                  </div>
                </td>
                <td className="px-6 py-4">
                  <div className="flex items-center gap-1.5 text-sm text-text-secondary">
                    <PiUsers size={14} className="text-text-muted" />
                    <span className="font-semibold">{cls.enrollmentCount}</span>
                    <span className="text-text-muted">{language === 'vi' ? 'SV' : 'stu.'}</span>
                  </div>
                </td>
                <td className="px-6 py-4">
                  <div className="flex items-center gap-2">
                    <span className={clsx("text-sm font-bold", getAttendanceColor(cls.attendanceRate))}>
                      {cls.attendanceRate}%
                    </span>
                    <div className="w-16 h-1.5 bg-surface-border rounded-full overflow-hidden">
                      <div
                        className={clsx("h-full rounded-full trans-all", getAttendanceBg(cls.attendanceRate))}
                        style={{ width: `${cls.attendanceRate}%` }}
                      />
                    </div>
                  </div>
                </td>
                <td className="px-6 py-4">
                  <span className={clsx(
                    "inline-flex items-center px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap trans-all hover:-translate-y-0.5",
                    cls.status === 'active'
                      ? "bg-emerald-600 text-white shadow-sm shadow-emerald-200/50"
                      : "bg-slate-500 text-white shadow-sm shadow-slate-200/50"
                  )}>
                    {cls.status === 'active' && <span className="w-1.5 h-1.5 rounded-full bg-white/80 mr-1.5 animate-pulse"></span>}
                    {cls.status === 'active'
                      ? (language === 'vi' ? 'Đang học' : 'Active')
                      : (language === 'vi' ? 'Đã kết thúc' : 'Completed')}
                  </span>
                </td>
                <td className="px-6 py-4 text-right">
                  <Link
                    href={`/lecturer/classes/${cls.id}`}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold trans-all hover:gap-2 text-text-muted hover:text-teal-600"
                  >
                    {language === 'vi' ? 'Chi tiết' : 'Details'}
                    <PiCaretRight size={12} />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
