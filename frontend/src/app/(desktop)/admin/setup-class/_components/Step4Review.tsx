'use client';

import { PiCheckCircleFill } from 'react-icons/pi';
import { useTranslations } from 'next-intl';

export default function Step4Review({ data }: { data: any }) {
  const t = useTranslations('Admin');

  const schedules = data.schedules && data.schedules.length > 0
    ? data.schedules
    : [{ dayOfWeek: data.dayOfWeek || 'Monday', startTime: data.startTime || '08:00', endTime: data.endTime || '11:00' }];

  const scheduleCount = schedules.length;

  return (
    <div className="w-full flex flex-col items-center gap-5 pt-6">
      <div className="w-14 h-14 bg-accent/10 text-accent rounded-2xl flex items-center justify-center">
        <PiCheckCircleFill size={28} />
      </div>

      <div className="text-center">
        <h2 className="text-lg font-bold text-text-primary font-heading">{t('qsReady')}</h2>
        <p className="text-text-muted text-sm mt-1">{t('qsReadyDesc')}</p>
      </div>

      <div className="grid grid-cols-3 gap-4 w-full">
        <div className="flex flex-col gap-2 p-4 bg-surface-input border border-surface-border rounded-xl">
          <div className="flex items-center gap-2">
            <span className="w-5 h-5 rounded-full bg-surface-card border border-surface-border flex items-center justify-center text-[10px] font-bold text-text-secondary">
              1
            </span>
            <span className="text-sm font-semibold text-text-primary">{t('qsSummary1')}</span>
          </div>
          <p className="text-xs text-text-muted leading-relaxed">
            {data.isNewSubject
              ? `${t('qsSummary1New')} ${data.newSubjectName || '…'} (${data.newSubjectCode || '…'})`
              : t('qsSummary1Existing')}
          </p>
        </div>

        <div className="flex flex-col gap-2 p-4 bg-surface-input border border-surface-border rounded-xl">
          <div className="flex items-center gap-2">
            <span className="w-5 h-5 rounded-full bg-surface-card border border-surface-border flex items-center justify-center text-[10px] font-bold text-text-secondary">
              2
            </span>
            <span className="text-sm font-semibold text-text-primary">{t('qsSummary2')}</span>
          </div>
          <p className="text-xs text-text-muted leading-relaxed">
            {t('qsSummary2Desc')}
          </p>
        </div>

        <div className="flex flex-col gap-2 p-4 bg-surface-input border border-surface-border rounded-xl">
          <div className="flex items-center gap-2">
            <span className="w-5 h-5 rounded-full bg-surface-card border border-surface-border flex items-center justify-center text-[10px] font-bold text-text-secondary">
              3
            </span>
            <span className="text-sm font-semibold text-text-primary">{t('qsSummary3')}</span>
          </div>
          <div className="text-xs text-text-muted leading-relaxed space-y-1">
            <p className="font-semibold text-text-primary">
              {t('qsScheduleSummaryTitle', { count: scheduleCount })}:
            </p>
            {schedules.map((s: any, idx: number) => (
              <p key={idx} className="truncate">
                • {s.dayOfWeek} · {s.startTime}–{s.endTime}
              </p>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
