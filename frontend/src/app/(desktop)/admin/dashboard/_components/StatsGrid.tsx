"use client";
import { PiTrendUp, PiUsersDuotone, PiBooksDuotone, PiCheckCircleDuotone, PiPulseDuotone } from 'react-icons/pi';
import clsx from 'clsx';
import { useTranslations, useLocale } from 'next-intl';
import type { AdminStats } from '@/lib/api/hooks/dashboard';

interface Props {
  stats?: AdminStats;
}

export default function StatsGrid({ stats }: Props) {
  const t = useTranslations('Admin');
  const language = useLocale();

  const statItems = [
    {
      title: t('totalClasses'),
      value: stats?.totalClasses ?? '-',
      icon: PiBooksDuotone,
      trend: '12%',
    },
    {
      title: t('students'),
      value: stats?.totalStudents ?? '-',
      icon: PiUsersDuotone,
      trend: '5%',
    },
    {
      title: t('attendanceRate'),
      value: stats ? `${stats.overallAttendanceRate}%` : '-',
      icon: PiCheckCircleDuotone,
      trend: '2%',
    },
    {
      title: t('ongoingSessions') || 'Ongoing',
      value: stats?.activeClassesNow ?? '-',
      icon: PiPulseDuotone,
      trend: '0%',
    }
  ];

  return (
    <div className="flex items-center gap-2">
      {statItems.map((stat, idx) => {
        const Icon = stat.icon;
        return (
          <div key={idx}
            className={clsx(
              "flex items-center gap-2 bg-surface-card border border-surface-border rounded-xl px-2.5 py-1.5 shrink-0 trans-all hover:-translate-y-0.5 hover:shadow-md hover:border-accent/30 cursor-default group animate-fade-in-up shadow-sm h-[48px]",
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
                <span className="text-[10px] font-bold text-emerald-600 flex items-center bg-emerald-50 dark:bg-emerald-500/10 px-1 rounded-sm">
                  <PiTrendUp size={10} className="mr-0.5" /> {stat.trend}
                </span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
