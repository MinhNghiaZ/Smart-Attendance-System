"use client";
import { PiTrendUp } from 'react-icons/pi';
import clsx from 'clsx';
import type { LecturerStatCard } from '../_types';
import { useLanguage } from '@/context/LanguageContext';

interface Props {
  stats: LecturerStatCard[];
}

export default function StatsGrid({ stats }: Props) {
  const { language } = useLanguage();

  const getStatTitle = (title: string) => {
    if (title === 'Lớp Phụ Trách') return language === 'vi' ? 'Lớp Phụ Trách' : 'Assigned Classes';
    if (title === 'Sinh Viên') return language === 'vi' ? 'Sinh Viên' : 'Students';
    if (title === 'Tỷ lệ Chuyên Cần') return language === 'vi' ? 'Tỷ lệ Chuyên Cần' : 'Attendance Rate';
    if (title === 'Buổi Dạy Hôm Nay') return language === 'vi' ? 'Buổi Dạy Hôm Nay' : 'Today Sessions';
    return title;
  };

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
      {stats.map((stat, idx) => {
        const Icon = stat.icon;
        return (
          <div key={idx}
            className={clsx(
              "relative bg-surface-card border border-surface-border rounded-2xl p-6 text-text-primary trans-all hover:-translate-y-1 hover:border-surface-border/80 cursor-default group animate-fade-in-up overflow-hidden shadow-sm",
              `stagger-${idx + 1}`
            )}
          >
            <div className="absolute -top-10 -right-10 w-32 h-32 rounded-full opacity-20 blur-[30px]" style={{ background: stat.gradient }} />
            <div className="relative z-10 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-text-muted mb-1 uppercase tracking-wider">{getStatTitle(stat.title)}</p>
                <h3 className="font-heading text-3xl font-bold">{stat.value}</h3>
              </div>
              <div className="w-12 h-12 rounded-xl bg-surface-input border border-surface-border flex items-center justify-center trans-all group-hover:scale-110">
                <Icon size={24} className="text-text-secondary group-hover:text-teal-500" />
              </div>
            </div>
            <div className="relative z-10 flex items-center gap-1.5 mt-4 text-xs font-medium text-teal-500">
              <PiTrendUp size={14} />
              <span>+8% <span className="text-text-muted font-normal">{language === 'vi' ? 'so với tuần trước' : 'vs last week'}</span></span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
