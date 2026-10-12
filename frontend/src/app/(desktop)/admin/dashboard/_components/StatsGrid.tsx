"use client";
import { PiUsersDuotone, PiBooksDuotone, PiCheckCircleDuotone, PiPulseDuotone } from 'react-icons/pi';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import type { AdminStats } from '@/lib/api/hooks/dashboard';

interface Props {
  stats?: AdminStats;
}

export default function StatsGrid({ stats }: Props) {
  const t = useTranslations('Admin');

  const statItems = [
    {
      title: t('totalClasses'),
      value: stats?.totalClasses ?? '-',
      icon: PiBooksDuotone,
    },
    {
      title: t('students'),
      value: stats?.totalStudents ?? '-',
      icon: PiUsersDuotone,
    },
    {
      title: t('attendanceRate'),
      value: stats ? `${stats.overallAttendanceRate}%` : '-',
      icon: PiCheckCircleDuotone,
    },
    {
      title: t('ongoingSessions') || 'Ongoing',
      value: stats?.activeClassesNow ?? '-',
      icon: PiPulseDuotone,
    },
  ];

  return (
    <div className="flex items-center gap-2">
      {statItems.map((stat, idx) => {
        const Icon = stat.icon;
        return (
          <div key={idx}
            className={clsx(
              "flex items-center gap-2 bg-surface-card border border-surface-border rounded-xl px-3 py-1.5 shrink-0 trans-all hover:-translate-y-0.5 hover:shadow-md hover:border-accent/30 cursor-default group animate-fade-in-up shadow-sm h-[48px]",
              `stagger-` + (idx + 1)
            )}
          >
            <div className="w-9 h-9 rounded-lg bg-surface-input flex items-center justify-center group-hover:scale-105 trans-all">
              <Icon size={18} className="text-text-secondary group-hover:text-accent" />
            </div>
            <div className="flex flex-col justify-center">
              <p className="text-[10px] font-bold text-text-muted uppercase tracking-wider leading-none mb-1">{stat.title}</p>
              <div className="flex items-end gap-1.5 leading-none">
                <h3 className="font-heading text-lg font-extrabold text-text-primary tracking-tight leading-none">{stat.value}</h3>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
