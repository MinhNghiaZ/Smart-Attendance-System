"use client";
import { PiClock, PiMapPin, PiCaretRight } from 'react-icons/pi';
import clsx from 'clsx';
import Link from 'next/link';
import type { TodayClassItem } from '../_types';
import { useTranslations, useLocale } from 'next-intl';

interface Props {
  classes: TodayClassItem[];
}

export default function TodayScheduleTable({ classes }: Props) {
  const language = useLocale();
  const tAdmin = useTranslations('Admin');
  const tLecturer = useTranslations('Lecturer');

  const getStatusLabel = (status: TodayClassItem['status']) => {
    if (status === 'ongoing') return language === 'vi' ? 'Đang diễn ra' : 'Ongoing';
    if (status === 'upcoming') return language === 'vi' ? 'Sắp tới' : 'Upcoming';
    return language === 'vi' ? 'Đã kết thúc' : 'Completed';
  };

  const getStatusColor = (status: TodayClassItem['status']) => {
    if (status === 'ongoing') return 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20';
    if (status === 'upcoming') return 'bg-amber-500/10 text-amber-600 border-amber-500/20';
    return 'bg-gray-500/10 text-gray-500 border-gray-500/20';
  };

  return (
    <div className="bg-surface-card rounded-2xl border border-surface-border trans-color animate-fade-in-up overflow-hidden shadow-sm">
      {/* Header */}
      <div className="flex items-center justify-between p-6 pb-4">
        <div>
          <h2 className="font-heading text-xl font-bold text-text-primary">{tLecturer('lecturerDashboardTodaySchedule')}</h2>
          <p className="text-text-muted text-sm mt-0.5">{tLecturer('lecturerDashboardTodayScheduleDesc')}</p>
        </div>
        <Link href="/lecturer/classes"
          className="flex items-center gap-1 text-sm font-semibold trans-all hover:gap-2"
          style={{ color: '#0d9488' }}
        >
          {tAdmin('adminDashboardViewAll')} <PiCaretRight size={14} />
        </Link>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-t border-surface-border">
              <th className="text-left px-6 py-3.5 text-[11px] uppercase tracking-wider font-semibold text-text-muted">{tAdmin('classId')}</th>
              <th className="text-left px-6 py-3.5 text-[11px] uppercase tracking-wider font-semibold text-text-muted">{tAdmin('className')}</th>
              <th className="text-left px-6 py-3.5 text-[11px] uppercase tracking-wider font-semibold text-text-muted">{tAdmin('classRoom')}</th>
              <th className="text-left px-6 py-3.5 text-[11px] uppercase tracking-wider font-semibold text-text-muted">{language === 'vi' ? 'Giờ học' : 'Time'}</th>
              <th className="text-left px-6 py-3.5 text-[11px] uppercase tracking-wider font-semibold text-text-muted">{tAdmin('classSize')}</th>
              <th className="text-left px-6 py-3.5 text-[11px] uppercase tracking-wider font-semibold text-text-muted">{tAdmin('classStatus')}</th>
              <th className="text-right px-6 py-3.5 text-[11px] uppercase tracking-wider font-semibold text-text-muted">{tAdmin('actions')}</th>
            </tr>
          </thead>
          <tbody>
            {classes.map((cls, idx) => (
              <tr key={cls.id} className={clsx(
                "trans-color hover:bg-surface-card-hover group",
                idx < classes.length - 1 && "border-b border-surface-border/50"
              )}>
                <td className="px-6 py-4">
                  <span className="font-bold text-sm" style={{ color: '#0d9488' }}>{cls.id}</span>
                </td>
                <td className="px-6 py-4">
                  <p className="text-sm font-semibold text-text-primary">{cls.name}</p>
                </td>
                <td className="px-6 py-4">
                  <div className="flex items-center gap-1.5 text-sm text-text-secondary">
                    <PiMapPin size={14} className="text-text-muted" />
                    {cls.room}
                  </div>
                </td>
                <td className="px-6 py-4">
                  <div className="flex items-center gap-1.5 text-sm text-text-secondary">
                    <PiClock size={14} className="text-text-muted" />
                    {cls.time}
                  </div>
                </td>
                <td className="px-6 py-4">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-text-primary">{cls.attendance}</span>
                    <div className="w-16 h-1.5 bg-surface-border rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full trans-all"
                        style={{
                          width: `${cls.progress}%`,
                          background: cls.progress > 80 ? 'linear-gradient(90deg, #10b981, #059669)' : cls.progress > 50 ? 'linear-gradient(90deg, #f59e0b, #d97706)' : 'linear-gradient(90deg, #ef4444, #dc2626)',
                        }}
                      />
                    </div>
                  </div>
                </td>
                <td className="px-6 py-4">
                  <span className={clsx(
                    "px-3 py-1 rounded-full text-xs font-semibold border",
                    getStatusColor(cls.status)
                  )}>
                    {getStatusLabel(cls.status)}
                  </span>
                </td>
                <td className="px-6 py-4 text-right">
                  <Link
                    href={`/lecturer/classes/${cls.id}`}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white trans-all hover:-translate-y-0.5 hover:shadow-lg"
                    style={{ background: 'linear-gradient(135deg, #0d9488, #0f766e)', boxShadow: '0 4px 12px rgba(13, 148, 136, 0.25)' }}
                  >
                    {language === 'vi' ? 'Điểm danh' : 'Attendance'}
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
