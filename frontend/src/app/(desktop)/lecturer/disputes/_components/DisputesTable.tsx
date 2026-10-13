"use client";
import { PiClock, PiCheckCircle, PiXCircle, PiScales, PiPaperclip } from 'react-icons/pi';
import clsx from 'clsx';
import type { Dispute } from '../_types';
import { useTranslations, useLocale } from 'next-intl';
import { getLocalizedCourseName } from '../../timetable/_utils/course-name';

interface Props {
  disputes: Dispute[];
  selectedDisputeId?: string | null;
  onViewDispute: (dispute: Dispute) => void;
}

export default function DisputesTable({
  disputes,
  selectedDisputeId,
  onViewDispute,
}: Props) {
  const t = useTranslations('Lecturer.DisputesTable');
  const locale = useLocale();

  const getStatusBadge = (status: string) => {
    const normalized = status?.toLowerCase();
    switch (normalized) {
      case 'approved':
        return {
          label: t('approved'),
          icon: PiCheckCircle,
          cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
          dot: 'bg-emerald-500',
        };
      case 'rejected':
        return {
          label: t('rejected'),
          icon: PiXCircle,
          cls: 'bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30',
          dot: 'bg-red-500',
        };
      case 'pending':
      default:
        return {
          label: t('pending'),
          icon: PiClock,
          cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30',
          dot: 'bg-amber-500 animate-pulse',
        };
    }
  };

  return (
    <div className="bg-surface-card rounded-2xl border border-surface-border shadow-xs trans-color overflow-hidden flex-1 flex flex-col min-h-0">
      <div className="overflow-auto custom-scrollbar flex-1">
        <table className="w-full relative min-w-[680px]">
          <thead className="sticky top-0 z-10 bg-surface-input shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
            <tr className="border-b border-surface-border">
              <th className="text-left px-4 py-2.5 text-[10px] uppercase tracking-wider font-bold text-text-muted">
                {t('student')}
              </th>
              <th className="text-left px-3.5 py-2.5 text-[10px] uppercase tracking-wider font-bold text-text-muted">
                {t('class')}
              </th>
              <th className="text-left px-3.5 py-2.5 text-[10px] uppercase tracking-wider font-bold text-text-muted">
                {t('session')}
              </th>
              <th className="text-left px-3.5 py-2.5 text-[10px] uppercase tracking-wider font-bold text-text-muted">
                {t('reason')}
              </th>
              <th className="text-left px-3.5 py-2.5 text-[10px] uppercase tracking-wider font-bold text-text-muted">
                {t('original')}
              </th>
              <th className="text-left px-3.5 py-2.5 text-[10px] uppercase tracking-wider font-bold text-text-muted">
                {t('status')}
              </th>
            </tr>
          </thead>
          <tbody>
            {disputes.map((dispute, idx) => {
              const badge = getStatusBadge(dispute.status);
              const isSelected = dispute.id === selectedDisputeId;
              const courseTitle = getLocalizedCourseName(
                dispute.className,
                dispute.classId,
                locale
              );

              return (
                <tr
                  key={dispute.id}
                  onClick={() => onViewDispute(dispute)}
                  className={clsx(
                    'trans-color cursor-pointer transition-all',
                    isSelected
                      ? 'bg-amber-500/10 dark:bg-amber-500/15 border-l-4 border-l-amber-500'
                      : 'hover:bg-surface-card-hover',
                    idx < disputes.length - 1 && 'border-b border-surface-border/50'
                  )}
                >
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <div
                        className="w-8 h-8 rounded-xl flex items-center justify-center text-white text-xs font-extrabold shrink-0 shadow-2xs"
                        style={{
                          background: 'linear-gradient(135deg, #f59e0b, #d97706)',
                        }}
                      >
                        {dispute.studentName?.charAt(0) || 'S'}
                      </div>
                      <div className="min-w-0">
                        <p className="text-[13px] font-bold text-text-primary leading-tight truncate">
                          {dispute.studentName}
                        </p>
                        <p className="text-[11px] text-text-muted font-mono leading-tight mt-0.5">
                          {dispute.mssv}
                        </p>
                      </div>
                    </div>
                  </td>

                  <td className="px-3.5 py-3">
                    <div className="flex flex-col gap-0.5">
                      <span className="inline-flex w-fit text-[11px] font-extrabold px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/25">
                        {dispute.classId}
                      </span>
                      <span className="text-[11px] text-text-muted truncate max-w-[140px]">
                        {courseTitle}
                      </span>
                    </div>
                  </td>

                  <td className="px-3.5 py-3 whitespace-nowrap">
                    <p className="text-xs font-mono font-bold text-text-primary">
                      {dispute.sessionDate}
                    </p>
                    <p className="text-[10.5px] text-text-muted font-mono mt-0.5">
                      {dispute.submittedAt}
                    </p>
                  </td>

                  <td className="px-3.5 py-3 max-w-[240px]">
                    <p className="text-xs text-text-secondary line-clamp-2 leading-relaxed">
                      {dispute.reason}
                    </p>
                    {dispute.evidenceUrl && (
                      <span className="inline-flex items-center gap-1 text-[10px] text-amber-600 dark:text-amber-400 font-bold mt-1">
                        <PiPaperclip size={11} />
                        {t('hasEvidence')}
                      </span>
                    )}
                  </td>

                  <td className="px-3.5 py-3 whitespace-nowrap">
                    <span
                      className={clsx(
                        'px-2 py-0.5 rounded-md text-[10.5px] font-bold border',
                        dispute.originalStatus === 'absent'
                          ? 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/25'
                          : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25'
                      )}
                    >
                      {dispute.originalStatus === 'absent' ? t('absent') : t('late')}
                    </span>
                  </td>

                  <td className="px-3.5 py-3 whitespace-nowrap">
                    <span
                      className={clsx(
                        'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border whitespace-nowrap',
                        badge.cls
                      )}
                    >
                      <span className={clsx('w-1.5 h-1.5 rounded-full', badge.dot)} />
                      {badge.label}
                    </span>
                  </td>
                </tr>
              );
            })}
            {disputes.length === 0 && (
              <tr>
                <td colSpan={6} className="py-16 text-center text-text-muted">
                  <PiScales size={40} className="mx-auto mb-2 opacity-20" />
                  <p className="text-sm font-medium">
                    {locale === 'vi'
                      ? 'Chưa có khiếu nại nào.'
                      : 'No disputes found.'}
                  </p>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
