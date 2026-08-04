"use client";
import { PiCheckCircle, PiWarning, PiXCircle } from 'react-icons/pi';
import { useLanguage } from '@/context/LanguageContext';
import type { ClassSession } from '../_types';

interface Props {
  sessions: ClassSession[];
}

export default function AttendanceReport({ sessions }: Props) {
  const { language } = useLanguage();

  const totalPresent = sessions.reduce((sum, s) => sum + s.presentCount, 0);
  const totalLate = sessions.reduce((sum, s) => sum + s.lateCount, 0);
  const totalAbsent = sessions.reduce((sum, s) => sum + s.absentCount, 0);
  const totalRecords = totalPresent + totalLate + totalAbsent;

  const presentPercent = totalRecords > 0 ? Math.round((totalPresent / totalRecords) * 100) : 0;
  const latePercent = totalRecords > 0 ? Math.round((totalLate / totalRecords) * 100) : 0;
  const absentPercent = totalRecords > 0 ? Math.round((totalAbsent / totalRecords) * 100) : 0;

  const stats = [
    { label: language === 'vi' ? 'Có mặt' : 'Present', value: totalPresent, percent: presentPercent, color: '#10b981', icon: PiCheckCircle },
    { label: language === 'vi' ? 'Đi trễ' : 'Late', value: totalLate, percent: latePercent, color: '#f59e0b', icon: PiWarning },
    { label: language === 'vi' ? 'Vắng mặt' : 'Absent', value: totalAbsent, percent: absentPercent, color: '#ef4444', icon: PiXCircle },
  ];

  return (
    <div className="bg-surface-card rounded-xl border border-surface-border trans-color px-4 py-2 shadow-sm h-full flex items-center">
      <div className="flex items-center gap-4 w-full">
        {/* Stats section - inline */}
        <div className="flex items-center gap-4 flex-1 min-w-0">
          {stats.map((stat) => {
            const Icon = stat.icon;
            return (
              <div key={stat.label} className="flex items-center gap-1.5">
                <Icon size={16} style={{ color: stat.color }} className="shrink-0" />
                <span className="text-[12px] font-semibold text-text-muted">{stat.label}</span>
                <span className="text-[15px] font-heading font-extrabold text-text-primary leading-none">{stat.value}</span>
                <span className="text-[11px] font-extrabold leading-none" style={{ color: stat.color }}>{stat.percent}%</span>
              </div>
            );
          })}
        </div>

        {/* Divider */}
        <div className="w-px h-5 bg-surface-border shrink-0" />

        {/* Export buttons - compact */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            className="px-3 py-1.5 rounded-lg text-[11px] font-bold text-white trans-all hover:-translate-y-0.5 whitespace-nowrap"
            style={{ background: 'linear-gradient(135deg, #0d9488, #0f766e)' }}>
            Excel
          </button>
          <button
            className="px-3 py-1.5 rounded-lg text-[11px] font-bold border border-surface-border text-text-secondary bg-surface-bg hover:bg-surface-card-hover trans-all hover:-translate-y-0.5 whitespace-nowrap">
            PDF
          </button>
        </div>
      </div>
    </div>
  );
}
