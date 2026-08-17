"use client";
import { PiClock, PiMapPin, PiCaretRight } from 'react-icons/pi';
import clsx from 'clsx';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { LecturerTodaySession } from '@/lib/api/hooks/dashboard';

interface Props {
  classes: LecturerTodaySession[];
}

export default function TodayScheduleTable({ classes }: Props) {
  const tAdmin = useTranslations('Admin');
  const tLecturer = useTranslations('Lecturer');
  const t = useTranslations('Lecturer.TodayScheduleTable');

  const getStatusLabel = (status: LecturerTodaySession['status']) => {
    if (status === 'ongoing') return t('ongoing') || 'Ongoing';
    if (status === 'upcoming') return t('upcoming') || 'Upcoming';
    if (status === 'completed') return t('completed') || 'Completed';
    return t('cancelled') || 'Cancelled';
  };

  const getStatusColor = (status: LecturerTodaySession['status']) => {
    if (status === 'ongoing') return 'bg-amber-500/10 text-amber-600 border-amber-500/20';
    if (status === 'upcoming') return 'bg-amber-500/10 text-amber-600 border-amber-500/20';
    if (status === 'cancelled') return 'bg-red-500/10 text-red-500 border-red-500/20';
    return 'bg-gray-500/10 text-gray-500 border-gray-500/20';
  };

  return (
    <div className="bg-surface-card rounded-2xl border border-surface-border trans-color animate-fade-in-up overflow-hidden shadow-sm">
      {/* Header */}
      <div className="flex items-center justify-between p-5 pb-3">
        <div>
          <h2 className="font-heading text-xl font-bold text-text-primary">{tLecturer('lecturerDashboardTodaySchedule')}</h2>
          <p className="text-text-muted text-sm mt-0.5">{tLecturer('lecturerDashboardTodayScheduleDesc')}</p>
        </div>
        <Link href="/lecturer/classes"
          className="flex items-center gap-1 text-sm font-semibold trans-all hover:gap-2"
          style={{ color: '#f59e0b' }}
        >
          {tAdmin('adminDashboardViewAll')} <PiCaretRight size={14} />
        </Link>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-t border-surface-border">
              <th className="text-left px-5 py-3 text-[11px] uppercase tracking-wider font-semibold text-text-muted">{tAdmin('classId') || "Class Code"}</th>
              <th className="text-left px-5 py-3 text-[11px] uppercase tracking-wider font-semibold text-text-muted">{tAdmin('className')}</th>
              <th className="text-left px-5 py-3 text-[11px] uppercase tracking-wider font-semibold text-text-muted">{tAdmin('classRoom')}</th>
              <th className="text-left px-5 py-3 text-[11px] uppercase tracking-wider font-semibold text-text-muted">{t('time') || 'Time'}</th>
              <th className="text-left px-5 py-3 text-[11px] uppercase tracking-wider font-semibold text-text-muted">{tAdmin('classSize')}</th>
              <th className="text-left px-5 py-3 text-[11px] uppercase tracking-wider font-semibold text-text-muted">{tAdmin('classStatus')}</th>
              <th className="text-right px-5 py-3 text-[11px] uppercase tracking-wider font-semibold text-text-muted">{tAdmin('actions')}</th>
            </tr>
          </thead>
          <tbody>
            {classes.map((cls, idx) => (
              <tr key={cls.sessionId} className={clsx(
                "trans-color hover:bg-surface-card-hover group",
                idx < classes.length - 1 && "border-b border-surface-border/50"
              )}>
                <td className="px-5 py-3">
                  <span className="font-bold text-sm" style={{ color: '#f59e0b' }}>{cls.courseCode}</span>
                </td>
                <td className="px-5 py-3">
                  <p className="text-sm font-semibold text-text-primary">{cls.courseName}</p>
                </td>
                <td className="px-5 py-3">
                  <div className="flex items-center gap-1.5 text-sm text-text-secondary">
                    <PiMapPin size={14} className="text-text-muted" />
                    {cls.building} - {cls.roomCode}
                  </div>
                </td>
                <td className="px-5 py-3">
                  <div className="flex items-center gap-1.5 text-sm text-text-secondary">
                    <PiClock size={14} className="text-text-muted" />
                    {cls.timeRange}
                  </div>
                </td>
                <td className="px-5 py-3">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-text-primary">{cls.attendanceRatio}</span>
                    <div className="w-16 h-1.5 bg-surface-border rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full trans-all"
                        style={{
                          width: `${cls.progressPercentage || 0}%`,
                          background: cls.progressPercentage > 80 ? 'linear-gradient(90deg, #10b981, #059669)' : cls.progressPercentage > 50 ? 'linear-gradient(90deg, #f59e0b, #d97706)' : 'linear-gradient(90deg, #ef4444, #dc2626)',
                        }}
                      />
                    </div>
                  </div>
                </td>
                <td className="px-5 py-3">
                  <span className={clsx(
                    "px-3 py-1 rounded-full text-xs font-semibold border",
                    getStatusColor(cls.status)
                  )}>
                    {getStatusLabel(cls.status)}
                  </span>
                </td>
                <td className="px-5 py-3 text-right">
                  <Link
                    href={`/lecturer/classes/${cls.sectionId}`}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white trans-all hover:-translate-y-0.5 hover:shadow-lg"
                    style={{ background: 'linear-gradient(135deg, #f59e0b, #d97706)', boxShadow: '0 4px 12px rgba(245, 158, 11, 0.25)' }}
                  >
                    {t('attendance') || 'Attendance'}
                    <PiCaretRight size={12} />
                  </Link>
                </td>
              </tr>
            ))}
            {classes.length === 0 && (
              <tr>
                <td colSpan={7} className="py-8 text-center text-text-muted font-medium">
                  {t('noSessionsToday') || "No sessions scheduled for today."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
