"use client";
import React, { useState, useEffect } from 'react';
import { PiClockCountdownDuotone, PiX, PiCheck, PiWarningCircleDuotone } from 'react-icons/pi';
import { useTranslations } from 'next-intl';
import toast from 'react-hot-toast';
import { useUpdateSessionControls } from '@/lib/api/hooks/attendance';

interface TimeWindowsModalProps {
  isOpen: boolean;
  onClose: () => void;
  sessionId: string;
  initialWindows?: {
    earlyBufferMinutes?: number | null;
    gracePeriodMinutes?: number | null;
    maxLateMinutes?: number | null;
  };
}

export default function TimeWindowsModal({
  isOpen,
  onClose,
  sessionId,
  initialWindows,
}: TimeWindowsModalProps) {
  const t = useTranslations('Lecturer.TimeWindowsModal');
  const updateControls = useUpdateSessionControls();

  const [earlyBuffer, setEarlyBuffer] = useState<number>(10);
  const [gracePeriod, setGracePeriod] = useState<number>(15);
  const [maxLate, setMaxLate] = useState<number>(30);

  useEffect(() => {
    if (isOpen) {
      setEarlyBuffer(initialWindows?.earlyBufferMinutes ?? 10);
      setGracePeriod(initialWindows?.gracePeriodMinutes ?? 15);
      setMaxLate(initialWindows?.maxLateMinutes ?? 30);
    }
  }, [isOpen, initialWindows]);

  if (!isOpen) return null;

  const isInvalid = gracePeriod > maxLate;

  const earlyPct = Math.min(100, Math.max(0, (earlyBuffer / 60) * 100));
  const gracePct = Math.min(100, Math.max(0, (gracePeriod / 180) * 100));
  const maxLatePct = Math.min(100, Math.max(0, (maxLate / 180) * 100));

  const handleSave = () => {
    if (isInvalid || updateControls.isPending) return;

    updateControls.mutate(
      {
        sessionId,
        data: {
          earlyBufferMinutes: Number(earlyBuffer),
          gracePeriodMinutes: Number(gracePeriod),
          maxLateMinutes: Number(maxLate),
        },
      },
      {
        onSuccess: () => {
          toast.success(t('saveSuccess'));
          onClose();
        },
        onError: (err: any) => {
          const msg = err?.response?.data?.message || t('saveError');
          toast.error(msg);
        },
      }
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-surface-card border border-surface-border rounded-2xl shadow-xl w-full max-w-md overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-surface-border flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <PiClockCountdownDuotone size={20} />
            </div>
            <div>
              <h3 className="text-base font-bold text-text-primary">
                {t('title')}
              </h3>
              <p className="text-xs text-text-muted">
                {t('desc')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-surface-card-hover transition-colors cursor-pointer"
          >
            <PiX size={18} />
          </button>
        </div>

        {/* Form Body */}
        <div className="p-5 space-y-4">
          {/* Early buffer */}
          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="text-xs font-semibold text-text-secondary">
                {t('earlyBufferMinutesLabel')}
              </label>
              <span className="text-xs font-bold text-blue-600 dark:text-blue-400">
                -{earlyBuffer} {t('minutesUnit')}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={60}
              step={5}
              value={earlyBuffer}
              onChange={(e) => setEarlyBuffer(Number(e.target.value))}
              className="range-slider range-slider-blue"
              style={{
                background: `linear-gradient(to right, #2563eb 0%, #2563eb ${earlyPct}%, #e2e8f0 ${earlyPct}%, #e2e8f0 100%)`,
              }}
            />
            <p className="text-[11px] text-text-muted mt-1">
              {t('earlyBufferDesc', { minutes: earlyBuffer })}
            </p>
          </div>

          {/* Grace period */}
          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="text-xs font-semibold text-text-secondary">
                {t('gracePeriodMinutesLabel')}
              </label>
              <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                +{gracePeriod} {t('minutesUnit')}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={180}
              step={5}
              value={gracePeriod}
              onChange={(e) => setGracePeriod(Number(e.target.value))}
              className="range-slider range-slider-emerald"
              style={{
                background: `linear-gradient(to right, #059669 0%, #059669 ${gracePct}%, #e2e8f0 ${gracePct}%, #e2e8f0 100%)`,
              }}
            />
            <p className="text-[11px] text-text-muted mt-1">
              {t('gracePeriodDesc', { minutes: gracePeriod })}{' '}
              <strong className="text-emerald-600 dark:text-emerald-400">{t('present')}</strong>.
            </p>
          </div>

          {/* Max late minutes */}
          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="text-xs font-semibold text-text-secondary">
                {t('maxLateMinutesLabel')}
              </label>
              <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
                +{maxLate} {t('minutesUnit')}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={180}
              step={5}
              value={maxLate}
              onChange={(e) => setMaxLate(Number(e.target.value))}
              className="range-slider range-slider-amber"
              style={{
                background: `linear-gradient(to right, #d97706 0%, #d97706 ${maxLatePct}%, #e2e8f0 ${maxLatePct}%, #e2e8f0 100%)`,
              }}
            />
            <p className="text-[11px] text-text-muted mt-1">
              {t('maxLateDesc', { grace: gracePeriod, maxLate })}{' '}
              <strong className="text-amber-600 dark:text-amber-400">{t('late')}</strong>. {t('lateWarning', { maxLate })}
            </p>
          </div>

          {/* Validation warning */}
          {isInvalid && (
            <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center gap-2 text-rose-600 dark:text-rose-400 text-xs font-medium">
              <PiWarningCircleDuotone size={16} className="shrink-0" />
              <span>{t('invalidRangeError', { maxLate })}</span>
            </div>
          )}

          {/* Visual summary preview */}
          <div className="p-3 bg-surface-input/50 rounded-xl border border-surface-border text-xs space-y-1.5">
            <span className="text-[11px] font-bold text-text-secondary uppercase tracking-wider block">
              {t('ruleSummaryTitle')}
            </span>
            <div className="flex items-center gap-1.5 text-[11px] flex-wrap">
              <span className="px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 font-semibold">
                {t('ruleOpen')}: -{earlyBuffer}m
              </span>
              <span className="text-text-muted">→</span>
              <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold">
                {t('rulePresent')}: 0 ~ +{gracePeriod}m
              </span>
              <span className="text-text-muted">→</span>
              <span className="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 font-semibold">
                {t('ruleLate')}: +{gracePeriod} ~ +{maxLate}m
              </span>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="px-5 py-3 border-t border-surface-border flex items-center justify-end gap-2.5 bg-surface-input/30">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl text-xs font-semibold text-text-secondary hover:text-text-primary hover:bg-surface-card-hover border border-surface-border transition-all cursor-pointer"
          >
            {t('cancel')}
          </button>
          <button
            type="button"
            disabled={isInvalid || updateControls.isPending}
            onClick={handleSave}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 active:scale-95 shadow-sm hover:shadow transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <PiCheck size={16} />
            <span>{updateControls.isPending ? t('saving') : t('save')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
