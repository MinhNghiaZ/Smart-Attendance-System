"use client";
import { useState, useEffect } from 'react';
import {
  PiX,
  PiCheckCircle,
  PiXCircle,
  PiCalendarBlank,
  PiClock,
  PiImageDuotone,
  PiScalesDuotone,
  PiChatTextDuotone,
  PiNotePencilDuotone,
  PiArrowRight,
  PiShieldCheckDuotone,
  PiWifiHighDuotone,
  PiMapPinDuotone,
} from 'react-icons/pi';
import clsx from 'clsx';
import type { Dispute } from '../_types';
import { useTranslations, useLocale } from 'next-intl';
import { getLocalizedCourseName } from '../../timetable/_utils/course-name';

interface Props {
  dispute: Dispute | null;
  onClose: () => void;
  onApprove: (id: string, lecturerNote?: string) => void;
  onReject: (id: string, lecturerNote?: string) => void;
  isSubmitting?: boolean;
}

export default function DisputeDetailPanel({
  dispute,
  onClose,
  onApprove,
  onReject,
  isSubmitting = false,
}: Props) {
  const t = useTranslations('Lecturer.DisputeDetailPanel');
  const locale = useLocale();
  const [lecturerNote, setLecturerNote] = useState('');
  const [showEvidencePreview, setShowEvidencePreview] = useState(false);

  useEffect(() => {
    setLecturerNote(dispute?.lecturerNote || '');
    setShowEvidencePreview(false);
  }, [dispute]);

  if (!dispute) return null;

  const normalizedStatus = dispute.status?.toLowerCase() || 'pending';
  const courseTitle = getLocalizedCourseName(
    dispute.className,
    dispute.classId,
    locale
  );

  const quickTemplates =
    locale === 'vi'
      ? [
          'Đã đối chiếu danh sách tại lớp, chấp thuận chuyển sang Có phép.',
          'Minh chứng hợp lệ, ghi nhận sinh viên có mặt tại lớp.',
          'Không đủ minh chứng hợp lệ theo quy định điểm danh.',
        ]
      : [
          'Verified against class roster, approved as Excused.',
          'Valid evidence provided, attendance confirmed.',
          'Insufficient evidence to override attendance record.',
        ];

  const statusMeta =
    normalizedStatus === 'approved'
      ? {
          label: locale === 'vi' ? 'Đã chấp thuận' : 'Approved',
          cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
          dot: 'bg-emerald-500',
        }
      : normalizedStatus === 'rejected'
      ? {
          label: locale === 'vi' ? 'Đã từ chối' : 'Rejected',
          cls: 'bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30',
          dot: 'bg-red-500',
        }
      : {
          label: locale === 'vi' ? 'Chờ xử lý' : 'Pending Review',
          cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30',
          dot: 'bg-amber-500 animate-pulse',
        };

  return (
    <div className="bg-surface-card rounded-2xl border border-surface-border shadow-sm flex flex-col h-full overflow-hidden">
      {/* ── 1. Panel Header ── */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-surface-border bg-surface-bg/40 shrink-0">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <PiScalesDuotone size={16} />
          </div>
          <h2 className="font-heading text-sm font-extrabold text-text-primary">
            {t('title')}
          </h2>
          <span
            className={clsx(
              'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10.5px] font-bold border',
              statusMeta.cls
            )}
          >
            <span className={clsx('w-1.5 h-1.5 rounded-full', statusMeta.dot)} />
            {statusMeta.label}
          </span>
        </div>

        <button
          onClick={onClose}
          className="p-1.5 rounded-lg hover:bg-surface-input text-text-muted hover:text-text-primary trans-all cursor-pointer"
          title={locale === 'vi' ? 'Đóng' : 'Close'}
        >
          <PiX size={16} />
        </button>
      </div>

      {/* ── 2. Student & Class Identity Banner ── */}
      <div className="px-4 py-3 border-b border-surface-border bg-gradient-to-r from-amber-500/[0.08] via-amber-500/[0.02] to-transparent shrink-0">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center text-white text-sm font-extrabold shrink-0 shadow-xs"
              style={{ background: 'linear-gradient(135deg, #f59e0b, #d97706)' }}
            >
              {dispute.studentName?.charAt(0) || 'S'}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-extrabold text-text-primary truncate">
                  {dispute.studentName}
                </h3>
                <span className="px-1.5 py-0.5 rounded bg-surface-card border border-surface-border text-[11px] font-mono font-bold text-text-secondary">
                  {dispute.mssv}
                </span>
              </div>
              <div className="flex items-center gap-1.5 mt-1 text-xs text-text-secondary truncate">
                <span className="px-1.5 py-0.2 rounded bg-amber-500 text-white text-[10px] font-extrabold uppercase shrink-0">
                  {dispute.classId}
                </span>
                <span className="font-semibold truncate">{courseTitle}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── 3. Compact 3-Column Telemetry Strip ── */}
      <div className="grid grid-cols-3 divide-x divide-surface-border border-b border-surface-border bg-surface-bg/50 shrink-0">
        <div className="px-3 py-2">
          <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-text-muted">
            <PiCalendarBlank size={12} className="text-amber-500 shrink-0" />
            <span>{t('sessionDate')}</span>
          </div>
          <p className="text-xs font-mono font-extrabold text-text-primary mt-0.5">
            {dispute.sessionDate}
          </p>
        </div>

        <div className="px-3 py-2">
          <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
            {t('currentStatusOriginal')}
          </div>
          <div className="flex items-center gap-1 mt-0.5">
            <span
              className={clsx(
                'px-1.5 py-0.2 rounded text-[10.5px] font-bold border',
                dispute.originalStatus === 'absent'
                  ? 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/25'
                  : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25'
              )}
            >
              {dispute.originalStatus === 'absent'
                ? t('absentOriginal')
                : t('lateOriginal')}
            </span>
            {normalizedStatus === 'approved' && (
              <>
                <PiArrowRight size={11} className="text-text-muted shrink-0" />
                <span className="px-1.5 py-0.2 rounded text-[10.5px] font-bold bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/25">
                  {locale === 'vi' ? 'Có phép' : 'Excused'}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="px-3 py-2">
          <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-text-muted">
            <PiClock size={12} className="text-blue-500 shrink-0" />
            <span>{t('submitted')}</span>
          </div>
          <p className="text-[11px] font-mono font-bold text-text-primary mt-0.5 truncate">
            {dispute.submittedAt}
          </p>
        </div>
      </div>

      {/* ── 4. Scrollable Body (Reason, Evidence, Lecturer Note) ── */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 custom-scrollbar min-h-0">
        {/* Student Dispute Reason */}
        <div>
          <div className="flex items-center gap-1.5 mb-1.5">
            <PiChatTextDuotone size={14} className="text-amber-500" />
            <h4 className="text-[11px] font-bold text-text-muted uppercase tracking-wider">
              {t('disputeReason')}
            </h4>
          </div>
          <div className="px-3.5 py-2.5 rounded-xl bg-surface-bg/80 border border-surface-border border-l-4 border-l-amber-500">
            <p className="text-xs sm:text-[13px] text-text-primary leading-relaxed font-medium">
              {dispute.reason}
            </p>
          </div>
        </div>

        {/* Attached Evidence */}
        {dispute.evidenceUrl && (
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <div className="flex items-center gap-1.5">
                <PiImageDuotone size={14} className="text-blue-500" />
                <h4 className="text-[11px] font-bold text-text-muted uppercase tracking-wider">
                  {t('attachedEvidence')}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setShowEvidencePreview((v) => !v)}
                className="text-[11px] font-bold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
              >
                {showEvidencePreview
                  ? locale === 'vi'
                    ? 'Thu gọn minh chứng'
                    : 'Hide preview'
                  : locale === 'vi'
                  ? 'Xem chi tiết minh chứng'
                  : 'View evidence details'}
              </button>
            </div>

            <div className="rounded-xl bg-surface-bg/80 border border-surface-border overflow-hidden">
              <button
                type="button"
                onClick={() => setShowEvidencePreview((v) => !v)}
                className="w-full px-3 py-2 flex items-center justify-between gap-2.5 hover:bg-surface-input/60 trans-all cursor-pointer text-left"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                    <PiImageDuotone size={18} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-text-primary truncate">
                      {locale === 'vi'
                        ? `Ảnh chụp màn hình điểm danh (${dispute.classId})`
                        : `Check-in Screenshot Evidence (${dispute.classId})`}
                    </p>
                    <p className="text-[10.5px] text-text-muted truncate font-mono">
                      {dispute.sessionDate} • {dispute.mssv}
                    </p>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 text-[10px] font-bold shrink-0">
                  {showEvidencePreview
                    ? locale === 'vi'
                      ? 'Đóng'
                      : 'Hide'
                    : locale === 'vi'
                    ? 'Mở xem'
                    : 'Preview'}
                </span>
              </button>

              {showEvidencePreview && (
                <div className="px-3.5 py-2.5 border-t border-surface-border bg-surface-card/70 space-y-2 text-xs">
                  {dispute.evidenceUrl.startsWith('http') ||
                  dispute.evidenceUrl.startsWith('data:image') ? (
                    <img
                      src={dispute.evidenceUrl}
                      alt="Dispute evidence"
                      className="w-full max-h-48 object-contain rounded-lg border border-surface-border"
                    />
                  ) : (
                    <div className="p-2.5 rounded-lg bg-surface-bg border border-surface-border space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-bold text-text-primary">
                        <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                          <PiShieldCheckDuotone size={14} />
                          {locale === 'vi'
                            ? 'Bản ghi nhật ký thiết bị đính kèm'
                            : 'Attached Device Diagnostic Snapshot'}
                        </span>
                        <span className="font-mono text-text-muted">
                          {dispute.submittedAt}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 text-[11px] text-text-secondary">
                        <span className="inline-flex items-center gap-1">
                          <PiWifiHighDuotone size={13} className="text-blue-500" />
                          SSID: EIU-Student-WiFi
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <PiMapPinDuotone size={13} className="text-amber-500" />
                          GPS: ±12m ({dispute.classId})
                        </span>
                      </div>
                      <p className="text-[10.5px] font-mono text-text-muted break-all">
                        File: {dispute.evidenceUrl.split('/').pop()}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Lecturer Resolution Note */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <div className="flex items-center gap-1.5">
              <PiNotePencilDuotone size={14} className="text-emerald-500" />
              <h4 className="text-[11px] font-bold text-text-muted uppercase tracking-wider">
                {locale === 'vi'
                  ? 'Ghi chú phản hồi của giảng viên'
                  : 'Lecturer Resolution Note'}
              </h4>
            </div>
          </div>

          {normalizedStatus === 'pending' ? (
            <div className="space-y-2">
              {/* Quick-fill suggestion pills */}
              <div className="flex flex-wrap gap-1">
                {quickTemplates.map((tpl, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setLecturerNote(tpl)}
                    className="px-2 py-0.5 rounded-md bg-surface-bg hover:bg-amber-500/10 border border-surface-border hover:border-amber-500/30 text-[10.5px] font-medium text-text-secondary hover:text-amber-600 transition-all cursor-pointer truncate max-w-full"
                  >
                    + {tpl}
                  </button>
                ))}
              </div>

              <textarea
                id="lecturer-note-input"
                rows={2}
                value={lecturerNote}
                onChange={(e) => setLecturerNote(e.target.value)}
                placeholder={
                  locale === 'vi'
                    ? 'Nhập ghi chú xử lý cho sinh viên (tùy chọn)...'
                    : 'Enter resolution note for student (optional)...'
                }
                className="w-full px-3 py-2 rounded-xl bg-surface-bg border border-surface-border text-xs sm:text-[13px] text-text-primary focus:outline-none focus:border-amber-500 resize-none"
              />
            </div>
          ) : (
            <div
              className={clsx(
                'px-3.5 py-2.5 rounded-xl border text-xs sm:text-[13px] leading-relaxed font-medium',
                normalizedStatus === 'approved'
                  ? 'bg-emerald-500/[0.06] border-emerald-500/25 text-text-primary'
                  : 'bg-red-500/[0.06] border-red-500/25 text-text-primary'
              )}
            >
              {dispute.lecturerNote ||
                (locale === 'vi' ? 'Không có ghi chú.' : 'No note provided.')}
            </div>
          )}
        </div>
      </div>

      {/* ── 5. Pinned Footer Action Bar (Always Visible!) ── */}
      <div className="px-4 py-3 border-t border-surface-border bg-surface-bg/50 shrink-0">
        {normalizedStatus === 'pending' ? (
          <div className="flex items-center gap-2.5">
            <button
              id="btn-reject-dispute"
              onClick={() => onReject(dispute.id, lecturerNote)}
              disabled={isSubmitting}
              className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-red-500/30 bg-red-500/5 hover:bg-red-500 hover:text-white text-red-600 dark:text-red-400 font-bold text-xs trans-all cursor-pointer disabled:opacity-50"
            >
              <PiXCircle size={16} />
              <span>{t('reject')}</span>
            </button>
            <button
              id="btn-approve-dispute"
              onClick={() => onApprove(dispute.id, lecturerNote)}
              disabled={isSubmitting}
              className="flex-[1.3] flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-white font-bold text-xs trans-all hover:brightness-105 shadow-xs cursor-pointer disabled:opacity-50"
              style={{
                background: 'linear-gradient(135deg, #10b981, #059669)',
              }}
            >
              <PiCheckCircle size={16} />
              <span>
                {locale === 'vi'
                  ? 'Chấp thuận (Chuyển Có phép)'
                  : 'Approve (Mark Excused)'}
              </span>
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between text-xs">
            <span
              className={clsx(
                'inline-flex items-center gap-1.5 font-bold',
                normalizedStatus === 'approved'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-red-600 dark:text-red-400'
              )}
            >
              {normalizedStatus === 'approved' ? (
                <PiCheckCircle size={16} />
              ) : (
                <PiXCircle size={16} />
              )}
              <span>
                {normalizedStatus === 'approved'
                  ? t('approvedMessage')
                  : t('rejectedMessage')}
              </span>
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
