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
              "rounded-[20px] p-6 text-white trans-all hover:-translate-y-1.5 cursor-default group animate-fade-in-up",
              `stagger-${idx + 1}`
            )}
            style={{ background: stat.gradient, boxShadow: `0 8px 25px ${stat.shadowColor}` }}
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-white/80 mb-1">{getStatTitle(stat.title)}</p>
                <h3 className="font-heading text-4xl font-bold">{stat.value}</h3>
              </div>
              <div className="w-14 h-14 rounded-2xl bg-white/20 backdrop-blur-sm flex items-center justify-center trans-all group-hover:scale-110 group-hover:rotate-3">
                <Icon size={26} className="text-white" />
              </div>
            </div>
            <div className="flex items-center gap-1.5 mt-4 text-sm text-white/70">
              <PiTrendUp size={14} />
              <span>+8% {language === 'vi' ? 'so với tuần trước' : 'compared to last week'}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
