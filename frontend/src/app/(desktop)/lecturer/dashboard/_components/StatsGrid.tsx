"use client";
import { PiBooksDuotone, PiUsersDuotone, PiCheckCircleDuotone, PiCalendarCheckDuotone } from 'react-icons/pi';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import type { LecturerStats } from '@/lib/api/hooks/dashboard';

interface Props {
  stats?: LecturerStats;
}

export default function StatsGrid({ stats }: Props) {
  const t = useTranslations('Lecturer.StatsGrid');

  const statItems = [
    {
      title: t('assignedClasses'),
      value: stats?.assignedClassesCount ?? '-',
      icon: PiBooksDuotone,
    },
    {
      title: t('students'),
      value: stats?.totalStudentsCount ?? '-',
      icon: PiUsersDuotone,
    },
    {
      title: t('attendanceRate'),
      value: stats ? `${stats.averageAttendanceRate}%` : '-',
      icon: PiCheckCircleDuotone,
    },
    {
      title: t('todaySessions'),
      value: stats?.todaySessionsCount ?? '-',
      icon: PiCalendarCheckDuotone,
    },
  ];

  return (
    <div className="flex items-center gap-2">
      {statItems.map((stat, idx) => {
        const Icon = stat.icon;
        return (
          <div
            key={idx}
            className={clsx(
              "flex items-center gap-2.5 bg-surface-card border border-surface-border rounded-xl px-3 py-1.5 shrink-0 trans-all hover:-translate-y-0.5 hover:shadow-md hover:border-amber-500/30 cursor-default group animate-fade-in-up shadow-sm h-[48px]",
              `stagger-` + (idx + 1)
            )}
          >
            <div className="w-9 h-9 rounded-lg bg-surface-input flex items-center justify-center group-hover:scale-105 trans-all">
              <Icon size={18} className="text-text-secondary group-hover:text-amber-500" />
            </div>
            <div className="flex flex-col justify-center">
              <p className="text-[10px] font-bold text-text-muted uppercase tracking-wider leading-none mb-1">
                {stat.title}
              </p>
              <h3 className="font-heading text-lg font-extrabold text-text-primary tracking-tight leading-none">
                {stat.value}
              </h3>
            </div>
          </div>
        );
      })}
    </div>
  );
}
