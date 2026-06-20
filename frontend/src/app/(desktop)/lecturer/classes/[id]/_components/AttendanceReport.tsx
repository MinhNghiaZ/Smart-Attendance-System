"use client";
import { PiCheckCircle, PiWarning, PiXCircle, PiChartBar } from 'react-icons/pi';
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
    <div className="bg-surface-card rounded-[20px] border border-surface-border trans-color p-6">
      <div className="flex items-center gap-2 mb-5">
        <PiChartBar size={20} className="text-teal-600" />
        <h3 className="font-heading text-lg font-bold text-text-primary">
          {language === 'vi' ? 'Tổng hợp điểm danh' : 'Attendance Summary'}
        </h3>
      </div>

      <div className="grid grid-cols-3 gap-4 mb-6">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <div key={stat.label} className="rounded-2xl p-4 border border-surface-border bg-surface-bg trans-color">
              <div className="flex items-center gap-2 mb-2">
                <Icon size={16} style={{ color: stat.color }} />
                <span className="text-xs font-semibold text-text-muted">{stat.label}</span>
              </div>
              <p className="text-2xl font-heading font-bold text-text-primary">{stat.value}</p>
              <div className="flex items-center gap-2 mt-2">
                <div className="flex-1 h-1.5 bg-surface-border rounded-full overflow-hidden">
                  <div className="h-full rounded-full trans-all" style={{ width: `${stat.percent}%`, background: stat.color }} />
                </div>
                <span className="text-xs font-bold" style={{ color: stat.color }}>{stat.percent}%</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Export Buttons */}
      <div className="flex gap-3">
        <button className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-semibold text-white trans-all hover:-translate-y-0.5 hover:shadow-lg"
                style={{ background: 'linear-gradient(135deg, #0d9488, #0f766e)', boxShadow: '0 4px 12px rgba(13, 148, 136, 0.25)' }}>
          {language === 'vi' ? 'Xuất Excel (.xlsx)' : 'Export Excel (.xlsx)'}
        </button>
        <button className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-semibold border border-surface-border text-text-primary bg-surface-card hover:bg-surface-card-hover trans-all hover:-translate-y-0.5">
          {language === 'vi' ? 'Xuất PDF' : 'Export PDF'}
        </button>
      </div>
    </div>
  );
}
