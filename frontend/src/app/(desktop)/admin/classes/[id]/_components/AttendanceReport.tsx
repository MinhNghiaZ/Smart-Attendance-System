"use client";
import { useState } from 'react';
import { PiCheckCircle, PiWarning, PiXCircle, PiChartBar, PiX, PiCalendarBlank, PiCalendar, PiCalendarDots } from 'react-icons/pi';
import { useLanguage } from '@/context/LanguageContext';
import type { ClassSession } from '../_types';
import clsx from 'clsx';

interface Props {
  sessions: ClassSession[];
}

type ExportRange = 'day' | 'week' | 'month' | 'semester';

interface ExportModalProps {
  type: 'excel' | 'pdf';
  onClose: () => void;
  onConfirm: (range: ExportRange) => void;
  language: string;
}

function ExportModal({ type, onClose, onConfirm, language }: ExportModalProps) {
  const [selected, setSelected] = useState<ExportRange>('semester');

  const ranges: { id: ExportRange; labelVi: string; labelEn: string; icon: React.ElementType; desc: string }[] = [
    { id: 'day',      labelVi: 'Theo ngày',     labelEn: 'By Day',      icon: PiCalendarBlank, desc: language === 'vi' ? 'Xuất dữ liệu của buổi đang chọn' : 'Export selected session data' },
    { id: 'week',     labelVi: 'Theo tuần',     labelEn: 'By Week',     icon: PiCalendarBlank, desc: language === 'vi' ? 'Xuất toàn bộ dữ liệu tuần hiện tại' : 'Export current week data' },
    { id: 'month',    labelVi: 'Theo tháng',    labelEn: 'By Month',    icon: PiCalendar,      desc: language === 'vi' ? 'Xuất toàn bộ dữ liệu tháng hiện tại' : 'Export current month data' },
    { id: 'semester', labelVi: 'Toàn học kỳ',  labelEn: 'Full Semester', icon: PiCalendarDots, desc: language === 'vi' ? 'Xuất toàn bộ học kỳ (khuyến nghị)' : 'Export entire semester (recommended)' },
  ];

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-gray-900/50 backdrop-blur-sm p-4" onClick={onClose}>
      <div
        className="bg-surface-card rounded-2xl p-6 w-full max-w-[420px] shadow-2xl border border-surface-border trans-color"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-5">
          <div>
            <h3 className="text-[17px] font-extrabold text-text-primary">
              {language === 'vi'
                ? `Xuất ${type === 'excel' ? 'Excel (.xlsx)' : 'PDF'}`
                : `Export ${type === 'excel' ? 'Excel (.xlsx)' : 'PDF'}`}
            </h3>
            <p className="text-[13px] text-text-muted mt-0.5">
              {language === 'vi' ? 'Chọn phạm vi dữ liệu cần xuất' : 'Select the date range to export'}
            </p>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-surface-card-hover text-text-muted hover:text-text-primary trans-color">
            <PiX size={20} />
          </button>
        </div>

        {/* Range options */}
        <div className="grid grid-cols-2 gap-3 mb-6">
          {ranges.map(range => {
            const Icon = range.icon;
            const isActive = selected === range.id;
            return (
              <button
                key={range.id}
                onClick={() => setSelected(range.id)}
                className={clsx(
                  "relative flex flex-col items-start gap-2 p-4 rounded-xl border trans-all text-left",
                  isActive
                    ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-500/10 shadow-sm shadow-emerald-100"
                    : "border-surface-border bg-surface-bg hover:border-emerald-300 hover:bg-surface-card-hover"
                )}
              >
                {range.id === 'semester' && (
                  <span className="absolute top-2 right-2 text-[9px] font-bold text-emerald-600 bg-emerald-100 dark:bg-emerald-500/20 px-1.5 py-0.5 rounded-full uppercase tracking-wider">
                    {language === 'vi' ? 'Đề xuất' : 'Suggested'}
                  </span>
                )}
                <div className={clsx(
                  "w-8 h-8 rounded-lg flex items-center justify-center",
                  isActive ? "bg-emerald-600 text-white" : "bg-surface-input text-text-secondary"
                )}>
                  <Icon size={18} />
                </div>
                <div>
                  <p className={clsx("text-[14px] font-bold", isActive ? "text-emerald-700 dark:text-emerald-400" : "text-text-primary")}>
                    {language === 'vi' ? range.labelVi : range.labelEn}
                  </p>
                  <p className="text-[12px] text-text-muted mt-0.5 leading-snug">{range.desc}</p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Actions */}
        <div className="flex gap-3">
          <button onClick={onClose}
            className="flex-1 py-2.5 rounded-xl border border-surface-border text-text-secondary text-sm font-semibold hover:bg-surface-card-hover trans-all">
            {language === 'vi' ? 'Hủy' : 'Cancel'}
          </button>
          <button
            onClick={() => { onConfirm(selected); onClose(); }}
            className="flex-1 py-2.5 rounded-xl text-white text-sm font-semibold trans-all hover:-translate-y-0.5 hover:shadow-md"
            style={{ background: type === 'excel' ? 'linear-gradient(135deg, #0d9488, #0f766e)' : 'linear-gradient(135deg, #6366f1, #4f46e5)' }}
          >
            {language === 'vi' ? 'Xuất ngay' : 'Export now'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AttendanceReport({ sessions }: Props) {
  const { language } = useLanguage();
  const [exportModal, setExportModal] = useState<'excel' | 'pdf' | null>(null);

  const totalPresent = sessions.reduce((sum, s) => sum + s.presentCount, 0);
  const totalLate = sessions.reduce((sum, s) => sum + s.lateCount, 0);
  const totalAbsent = sessions.reduce((sum, s) => sum + s.absentCount, 0);
  const totalRecords = totalPresent + totalLate + totalAbsent;

  const presentPercent = totalRecords > 0 ? Math.round((totalPresent / totalRecords) * 100) : 0;
  const latePercent = totalRecords > 0 ? Math.round((totalLate / totalRecords) * 100) : 0;
  const absentPercent = totalRecords > 0 ? Math.round((totalAbsent / totalRecords) * 100) : 0;

  const stats = [
    { label: language === 'vi' ? 'Có mặt' : 'Present', value: totalPresent, percent: presentPercent, color: '#10b981', icon: PiCheckCircle },
    { label: language === 'vi' ? 'Đi trễ' : 'Late',    value: totalLate,    percent: latePercent,    color: '#f59e0b', icon: PiWarning },
    { label: language === 'vi' ? 'Vắng mặt' : 'Absent', value: totalAbsent, percent: absentPercent,  color: '#ef4444', icon: PiXCircle },
  ];

  const handleConfirmExport = (range: ExportRange) => {
    // Placeholder – actual export logic goes here
    console.log('Export', exportModal, 'range:', range);
  };

  return (
    <>
      <div className="bg-surface-card rounded-xl border border-surface-border trans-color px-4 py-2 shrink-0 h-full flex items-center">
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
              onClick={() => setExportModal('excel')}
              className="px-3 py-1.5 rounded-lg text-[11px] font-bold text-white trans-all hover:-translate-y-0.5 whitespace-nowrap"
              style={{ background: 'linear-gradient(135deg, #0d9488, #0f766e)' }}>
              {language === 'vi' ? 'Excel' : 'Excel'}
            </button>
            <button
              onClick={() => setExportModal('pdf')}
              className="px-3 py-1.5 rounded-lg text-[11px] font-bold border border-surface-border text-text-secondary bg-surface-bg hover:bg-surface-card-hover trans-all hover:-translate-y-0.5 whitespace-nowrap">
              PDF
            </button>
          </div>
        </div>
      </div>

      {/* Export Range Modal */}
      {exportModal && (
        <ExportModal
          type={exportModal}
          onClose={() => setExportModal(null)}
          onConfirm={handleConfirmExport}
          language={language}
        />
      )}
    </>
  );
}
