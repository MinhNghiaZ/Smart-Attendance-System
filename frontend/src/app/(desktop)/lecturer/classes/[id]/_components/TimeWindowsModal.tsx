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
  const t = useTranslations('common');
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
          toast.success(t('timeWindowsSaved') || 'Đã lưu cài đặt khung giờ điểm danh');
          onClose();
        },
        onError: (err: any) => {
          const msg = err?.response?.data?.message || 'Không thể cập nhật khung giờ';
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
            <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <PiClockCountdownDuotone size={20} />
            </div>
            <div>
              <h3 className="text-base font-bold text-text-primary">
                {t('attendanceTimeWindows') || 'Cài đặt khung giờ điểm danh'}
              </h3>
              <p className="text-xs text-text-muted">
                {t('timeWindowsDesc') || 'Thiết lập thời gian mở cổng và mốc tính trễ'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-surface-hover transition-colors"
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
                {t('earlyBufferMinutesLabel') || 'Mở cổng trước giờ học (phút)'}
              </label>
              <span className="text-xs font-bold text-primary">-{earlyBuffer} phút</span>
            </div>
            <input
              type="range"
              min={0}
              max={60}
              step={5}
              value={earlyBuffer}
              onChange={(e) => setEarlyBuffer(Number(e.target.value))}
              className="w-full accent-primary h-2 bg-surface-input rounded-lg cursor-pointer"
            />
            <p className="text-[11px] text-text-muted mt-1">
              Sinh viên có thể bắt đầu điểm danh từ {earlyBuffer} phút trước khi ca học bắt đầu.
            </p>
          </div>

          {/* Grace period */}
          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="text-xs font-semibold text-text-secondary">
                {t('gracePeriodMinutesLabel') || 'Tính đúng giờ trong vòng (phút)'}
              </label>
              <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                +{gracePeriod} phút
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={180}
              step={5}
              value={gracePeriod}
              onChange={(e) => setGracePeriod(Number(e.target.value))}
              className="w-full accent-emerald-500 h-2 bg-surface-input rounded-lg cursor-pointer"
            />
            <p className="text-[11px] text-text-muted mt-1">
              Điểm danh từ 0 đến +{gracePeriod} phút tính là <strong className="text-emerald-600 dark:text-emerald-400">Có mặt</strong>.
            </p>
          </div>

          {/* Max late minutes */}
          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="text-xs font-semibold text-text-secondary">
                {t('maxLateMinutesLabel') || 'Cho phép đi trễ tối đa (phút)'}
              </label>
              <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
                +{maxLate} phút
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={180}
              step={5}
              value={maxLate}
              onChange={(e) => setMaxLate(Number(e.target.value))}
              className="w-full accent-amber-500 h-2 bg-surface-input rounded-lg cursor-pointer"
            />
            <p className="text-[11px] text-text-muted mt-1">
              Từ +{gracePeriod} đến +{maxLate} phút tính là <strong className="text-amber-600 dark:text-amber-400">Đi trễ</strong>. Sau +{maxLate} phút cổng đóng và tính Vắng.
            </p>
          </div>

          {/* Validation warning */}
          {isInvalid && (
            <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center gap-2 text-rose-600 dark:text-rose-400 text-xs font-medium">
              <PiWarningCircleDuotone size={16} className="shrink-0" />
              <span>Thời gian tính đúng giờ không được lớn hơn thời gian trễ tối đa (+{maxLate}m).</span>
            </div>
          )}

          {/* Visual summary preview */}
          <div className="p-3 bg-surface-input/50 rounded-xl border border-surface-border text-xs space-y-1.5">
            <span className="text-[11px] font-bold text-text-secondary uppercase tracking-wider block">
              Tóm tắt quy tắc ca học này:
            </span>
            <div className="flex items-center gap-1.5 text-[11px]">
              <span className="px-1.5 py-0.5 rounded bg-primary/10 text-primary font-semibold">
                Mở cổng: -{earlyBuffer}m
              </span>
              <span>→</span>
              <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold">
                Đúng giờ: 0 ~ +{gracePeriod}m
              </span>
              <span>→</span>
              <span className="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 font-semibold">
                Đi trễ: +{gracePeriod} ~ +{maxLate}m
              </span>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="px-5 py-3 border-t border-surface-border flex items-center justify-end gap-2 bg-surface-input/20">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-text-muted hover:text-text-primary hover:bg-surface-hover rounded-xl transition-colors cursor-pointer"
          >
            {t('cancel') || 'Hủy'}
          </button>
          <button
            type="button"
            disabled={isInvalid || updateControls.isPending}
            onClick={handleSave}
            className="px-4 py-2 text-xs font-bold text-white bg-primary hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl transition-all shadow-sm flex items-center gap-1.5 cursor-pointer"
          >
            <PiCheck size={14} />
            <span>{updateControls.isPending ? 'Đang lưu...' : t('save') || 'Lưu cài đặt'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
