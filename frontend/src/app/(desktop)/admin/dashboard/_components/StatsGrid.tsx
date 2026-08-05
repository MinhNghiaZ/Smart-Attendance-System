"use client";
import { PiTrendUp } from 'react-icons/pi';
import clsx from 'clsx';
import type { StatCard } from '../_types';
import { useTranslations, useLocale } from 'next-intl';

interface Props {
  stats: StatCard[];
}

export default function StatsGrid({ stats }: Props) {
  const t = useTranslations('Admin');
  const language = useLocale();

  const getStatTitle = (title: string) => {
    if (title === 'Tổng Lớp Học') return language === 'vi' ? 'Tổng Lớp Học' : 'Total Classes';
    if (title === 'Sinh Viên' || title === 'Sinh viên') return language === 'vi' ? 'Sinh Viên' : 'Students';
    if (title === 'Tỷ lệ Chuyên Cần') return language === 'vi' ? 'Tỷ lệ Chuyên Cần' : 'Attendance Rate';
    if (title === 'Ca Đang Diễn Ra') return language === 'vi' ? 'Ca Đang Diễn Ra' : 'Ongoing Sessions';
    return title;
  };

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
      {stats.map((stat, idx) => {
        const Icon = stat.icon;
        return (
          <div key={idx}
            className={clsx(
              "relative bg-surface-card border border-surface-border rounded-3xl p-7 text-text-primary trans-all hover:-translate-y-1.5 hover:shadow-lg hover:border-surface-border cursor-default group animate-fade-in-up overflow-hidden shadow-sm",
              `stagger-${idx + 1}`
            )}
          >
            <div className="absolute -top-10 -right-10 w-32 h-32 rounded-full opacity-20 blur-[30px]" style={{ background: stat.gradient }} />
            <div className="relative z-10 flex items-center justify-between">
              <div>
                <p className="text-[13px] font-bold text-text-muted mb-2 uppercase tracking-wider">{getStatTitle(stat.title)}</p>
                <h3 className="font-heading text-4xl font-extrabold text-text-primary tracking-tight">{stat.value}</h3>
              </div>
              <div className="w-12 h-12 rounded-xl bg-surface-input border border-surface-border flex items-center justify-center trans-all group-hover:scale-110">
                <Icon size={24} className="text-text-secondary group-hover:text-accent" />
              </div>
            </div>
            <div className="relative z-10 flex items-center gap-1.5 mt-6 text-[12px] font-bold text-white bg-gradient-to-r from-emerald-500 to-emerald-600 w-fit px-3 py-1.5 rounded-lg shadow-sm shadow-emerald-200">
              <PiTrendUp size={14} />
              <span>+12% <span className="opacity-80 font-medium">{t("adminDashboardWeekTrend")}</span></span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
