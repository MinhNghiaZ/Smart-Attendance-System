'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { PiCheckBold, PiXBold, PiCaretLeftBold, PiCaretRightBold, PiUser, PiClock, PiIdentificationCard, PiSpinnerGap } from 'react-icons/pi';

export interface FaceReviewItem {
  attendanceId: string;
  studentId: string;
  studentName: string;
  studentCode?: string;
  mssv?: string;
  submittedAt?: string;
  capturedAt?: string;
  status: string;
  hasOriginalFace: boolean;
  hasCheckInPhoto: boolean;
}

interface Props {
  queue: FaceReviewItem[];
  currentIndex: number;
  onClose: () => void;
  onApprove: (attendanceId: string) => Promise<void>;
  onReject: (attendanceId: string) => Promise<void>;
  onNavigate: (index: number) => void;
}

export default function FaceReviewQueueModal({
  queue,
  currentIndex,
  onClose,
  onApprove,
  onReject,
  onNavigate,
}: Props) {
  const [isProcessing, setIsProcessing] = useState(false);
  const t = useTranslations('Admin.AttendanceTable');
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || '/api';

  if (!queue || queue.length === 0) return null;

  const currentItem = queue[currentIndex] || queue[0];
  const total = queue.length;
  const isMultiple = total > 1;

  const handleApprove = async () => {
    if (isProcessing) return;
    try {
      setIsProcessing(true);
      await onApprove(currentItem.attendanceId);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleReject = async () => {
    if (isProcessing) return;
    try {
      setIsProcessing(true);
      await onReject(currentItem.attendanceId);
    } finally {
      setIsProcessing(false);
    }
  };

  const studentCode = currentItem.studentCode || currentItem.mssv || '—';
  const timestamp = currentItem.submittedAt || currentItem.capturedAt || '';
  const formattedTime = (() => {
    try {
      return timestamp
        ? new Date(timestamp).toLocaleTimeString('vi-VN', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          })
        : '—';
    } catch {
      return timestamp;
    }
  })();

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="relative bg-white dark:bg-surface-card rounded-3xl max-w-2xl w-full p-6 shadow-2xl flex flex-col border border-surface-border overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-surface-border pb-4 mb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-3 w-3 rounded-full bg-amber-500 animate-pulse" />
            <h3 className="text-lg font-bold text-text-primary">
              {t('faceReviewModalTitle')} {isMultiple && `(${currentIndex + 1}/${total})`}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-surface-input flex items-center justify-center text-text-muted hover:text-text-primary hover:bg-surface-card-hover transition-colors"
          >
            <PiXBold size={16} />
          </button>
        </div>

        {/* Student metadata info */}
        <div className="bg-surface-input/60 rounded-2xl p-4 mb-5 border border-surface-border/60">
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <div className="flex items-center gap-2">
              <PiUser className="text-blue-500" size={18} />
              <span className="font-bold text-text-primary">{currentItem.studentName}</span>
            </div>
            <div className="flex items-center gap-2">
              <PiIdentificationCard className="text-amber-500" size={18} />
              <span className="font-medium text-text-secondary">{t('mssv')}: {studentCode}</span>
            </div>
            <div className="flex items-center gap-2">
              <PiClock className="text-emerald-500" size={18} />
              <span className="font-medium text-text-secondary">{t('faceReviewModalTime', { time: formattedTime })}</span>
            </div>
          </div>
          <p className="mt-2 text-xs text-text-muted leading-relaxed">
            {t('faceReviewModalDesc')}
          </p>
        </div>

        {/* Comparative Image Frames */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
          {/* Frame 1: Ảnh gốc */}
          <div className="flex flex-col items-center">
            <span className="text-xs font-bold text-text-secondary mb-2 uppercase tracking-wider">
              {t('faceReviewOriginalPhoto')}
            </span>
            <div className="w-full aspect-square rounded-2xl overflow-hidden bg-surface-input border-2 border-surface-border flex items-center justify-center relative">
              {currentItem.hasOriginalFace ? (
                <img
                  src={`${apiUrl}/biometrics/image/${currentItem.studentId}`}
                  alt={t('faceReviewOriginalPhoto')}
                  className="w-full h-full object-cover"
                  crossOrigin="use-credentials"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src =
                      `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 100 100"><text x="50" y="50" dominant-baseline="middle" text-anchor="middle" font-family="sans-serif" font-size="11" fill="gray">${encodeURIComponent(t('faceReviewNoOriginalPhoto'))}</text></svg>`;
                  }}
                />
              ) : (
                <div className="flex flex-col items-center justify-center text-text-muted p-4 text-center">
                  <PiUser size={36} className="mb-2 opacity-50" />
                  <span className="text-xs font-semibold">{t('faceReviewNoOriginalPhoto')}</span>
                </div>
              )}
            </div>
          </div>

          {/* Frame 2: Ảnh quét mới */}
          <div className="flex flex-col items-center">
            <span className="text-xs font-bold text-amber-600 dark:text-amber-400 mb-2 uppercase tracking-wider">
              {t('faceReviewNewPhoto')}
            </span>
            <div className="w-full aspect-square rounded-2xl overflow-hidden bg-surface-input border-2 border-amber-400 dark:border-amber-500 flex items-center justify-center relative shadow-lg shadow-amber-500/10">
              <img
                src={`${apiUrl}/attendance/${currentItem.attendanceId}/image`}
                alt={t('faceReviewNewPhoto')}
                className="w-full h-full object-cover"
                crossOrigin="use-credentials"
                onError={(e) => {
                  (e.target as HTMLImageElement).src =
                    `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 100 100"><text x="50" y="50" dominant-baseline="middle" text-anchor="middle" font-family="sans-serif" font-size="11" fill="gray">${encodeURIComponent(t('faceReviewImageError'))}</text></svg>`;
                }}
              />
            </div>
          </div>
        </div>

        {/* Navigation if multiple */}
        {isMultiple && (
          <div className="flex items-center justify-between mb-4 px-2">
            <button
              type="button"
              disabled={currentIndex === 0 || isProcessing}
              onClick={() => onNavigate(currentIndex - 1)}
              className="flex items-center gap-1.5 text-xs font-semibold text-text-secondary hover:text-text-primary disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <PiCaretLeftBold size={14} /> {t('faceReviewPrev')}
            </button>
            <span className="text-xs text-text-muted">
              {currentIndex + 1} / {total}
            </span>
            <button
              type="button"
              disabled={currentIndex === total - 1 || isProcessing}
              onClick={() => onNavigate(currentIndex + 1)}
              className="flex items-center gap-1.5 text-xs font-semibold text-text-secondary hover:text-text-primary disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              {t('faceReviewNext')} <PiCaretRightBold size={14} />
            </button>
          </div>
        )}

        {/* Action Buttons */}
        <div className="grid grid-cols-2 gap-3 pt-2">
          <button
            type="button"
            disabled={isProcessing}
            onClick={handleReject}
            className="flex items-center justify-center gap-2 h-12 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 font-bold text-sm border border-red-500/20 transition-all duration-200 active:scale-[0.98] disabled:opacity-50"
          >
            {isProcessing ? <PiSpinnerGap className="animate-spin" size={18} /> : <PiXBold size={16} />}
            {t('faceReviewRejectBtn')}
          </button>

          <button
            type="button"
            disabled={isProcessing}
            onClick={handleApprove}
            className="flex items-center justify-center gap-2 h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-lg shadow-emerald-600/25 transition-all duration-200 active:scale-[0.98] disabled:opacity-50"
          >
            {isProcessing ? <PiSpinnerGap className="animate-spin" size={18} /> : <PiCheckBold size={16} />}
            {t('faceReviewApproveBtn')}
          </button>
        </div>
      </div>
    </div>
  );
}
