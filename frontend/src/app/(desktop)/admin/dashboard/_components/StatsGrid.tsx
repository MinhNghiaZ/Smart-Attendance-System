"use client";
import { LuTrendingUp } from 'react-icons/lu';
import clsx from 'clsx';
import type { StatCard } from '../_types';

interface Props {
  stats: StatCard[];
}

export default function StatsGrid({ stats }: Props) {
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
                <p className="text-sm font-medium text-white/80 mb-1">{stat.title}</p>
                <h3 className="font-heading text-4xl font-bold">{stat.value}</h3>
              </div>
              <div className="w-14 h-14 rounded-2xl bg-white/20 backdrop-blur-sm flex items-center justify-center trans-all group-hover:scale-110 group-hover:rotate-3">
                <Icon size={26} className="text-white" />
              </div>
            </div>
            <div className="flex items-center gap-1.5 mt-4 text-sm text-white/70">
              <LuTrendingUp size={14} />
              <span>+12% so với tuần trước</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
