'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import {
  PiCheckCircle, PiXCircle, PiWarning, PiBookOpen,
  PiClock, PiClockCounterClockwise, PiArrowCounterClockwise,
  PiWifiHigh, PiNavigationArrow, PiScanSmiley, PiLockKey,
} from 'react-icons/pi';
import { motion } from 'framer-motion';
import { useTranslations, useLocale } from 'next-intl';
import type { CheckinResult as CheckinResultType } from '../_types';

interface Props {
  result: CheckinResultType;
  onRetry: () => void;
  onStartReRegistration?: () => void;
  faceAttempts?: number;
  onOpenGpsGuide?: () => void;
}

// Map failureReason → icon và màu
const FAILURE_ICONS: Record<string, { icon: React.ElementType; color: string; bg: string }> = {
  SESSION_NOT_FOUND: { icon: PiWarning,         color: 'text-amber-600',  bg: 'bg-amber-100' },
  NOT_ENROLLED:      { icon: PiWarning,         color: 'text-amber-600',  bg: 'bg-amber-100' },
  IP_NOT_ALLOWED:    { icon: PiWifiHigh,        color: 'text-orange-600', bg: 'bg-orange-100' },
  OUT_OF_RANGE:      { icon: PiNavigationArrow, color: 'text-red-600',    bg: 'bg-red-100' },
  GPS_MISSING:       { icon: PiNavigationArrow, color: 'text-red-600',    bg: 'bg-red-100' },
  INVALID_COORDS:    { icon: PiNavigationArrow, color: 'text-red-600',    bg: 'bg-red-100' },
  ROOM_NOT_FOUND:    { icon: PiNavigationArrow, color: 'text-red-600',    bg: 'bg-red-100' },
  LIVENESS_FAILED:   { icon: PiScanSmiley,      color: 'text-red-600',    bg: 'bg-red-100' },
  MASK_DETECTED:     { icon: PiScanSmiley,      color: 'text-amber-600',  bg: 'bg-amber-100' },
  SUNGLASSES_DETECTED: { icon: PiScanSmiley,    color: 'text-amber-600',  bg: 'bg-amber-100' },
    LOW_SIMILARITY:    { icon: PiScanSmiley,      color: 'text-red-600',    bg: 'bg-red-100' },
  FACE_RECOGNITION_BELOW_THRESHOLD: { icon: PiScanSmiley, color: 'text-red-600', bg: 'bg-red-100' },
  AI_SERVICE_DOWN:   { icon: PiWarning,         color: 'text-red-600',    bg: 'bg-red-100' },
  FACE_NOT_FOUND:    { icon: PiScanSmiley,      color: 'text-red-600',    bg: 'bg-red-100' },
  MULTIPLE_FACES:    { icon: PiScanSmiley,      color: 'text-red-600',    bg: 'bg-red-100' },
  NOT_REGISTERED:    { icon: PiScanSmiley,      color: 'text-amber-600',  bg: 'bg-amber-100' },
  FACE_IMAGE_MISSING:{ icon: PiScanSmiley,      color: 'text-red-600',    bg: 'bg-red-100' },
  AI_ERROR:          { icon: PiWarning,         color: 'text-red-600',    bg: 'bg-red-100' },
  TIMEOUT:           { icon: PiWarning,         color: 'text-amber-600',  bg: 'bg-amber-100' },
  UNKNOWN_ERROR:     { icon: PiWarning,         color: 'text-amber-600',  bg: 'bg-amber-100' },
  LOCKED_BY_MANUAL:  { icon: PiLockKey,         color: 'text-amber-600',  bg: 'bg-amber-100' },
  SESSION_CANCELLED: { icon: PiWarning,         color: 'text-red-600',    bg: 'bg-red-100' },
  SESSION_COMPLETED: { icon: PiClock,           color: 'text-slate-600',  bg: 'bg-slate-100' },
  ALREADY_CHECKED_IN:{ icon: PiCheckCircle,     color: 'text-emerald-600', bg: 'bg-emerald-100' },
  CHECKIN_EXPIRED:   { icon: PiClock,           color: 'text-red-600',    bg: 'bg-red-100' },
  SESSION_NOT_STARTED:{ icon: PiClock,          color: 'text-amber-600',  bg: 'bg-amber-100' },
};


export default function CheckinResult({
  result,
  onRetry,
  onStartReRegistration,
  faceAttempts = 0,
  onOpenGpsGuide,
}: Props) {
  const language = useLocale();
  const t = useTranslations('Student');

  const isPendingFaceReview = Boolean(result.note?.includes('PENDING_FACE_REVIEW'));
  const isPresent = result.status === 'present';
  const isLate    = result.status === 'late';
  const isSuccess = isPresent || isLate;
  const isFailed  = result.status === 'failed';
  const isLocked  = result.status === 'locked';

  const timestamp = useMemo(() => {
    const now = result.checkedInAt ? new Date(result.checkedInAt) : new Date();
    const locale = language === 'vi' ? 'vi-VN' : 'en-US';
    return {
      time: now.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }),
      date: now.toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: 'numeric' }),
    };
  }, [result.checkedInAt, language]);

  const getFailureMessage = (reason: string) => {
    try {
      const translate = t as unknown as (k: string) => string;
      return translate(`CheckinResult.failure_${reason}`);
    } catch {
      return reason.replace(/_/g, ' ');
    }
  };

  const failureInfo = result.failureReason
    ? (FAILURE_ICONS[result.failureReason] ?? FAILURE_ICONS.UNKNOWN_ERROR)
    : FAILURE_ICONS.UNKNOWN_ERROR;

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.92 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.45, ease: 'easeOut' }}
      className="px-5 py-8 flex flex-col items-center"
    >
      {/* Icon chính */}
      <div className="relative mb-6">
        {isPendingFaceReview ? (
          <>
            <motion.div
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 0.1, duration: 0.6 }}
              className="absolute -inset-8 rounded-full bg-amber-100/60"
            />
            <motion.div
              animate={{ scale: [1, 1.12, 1], opacity: [0.3, 0, 0.3] }}
              transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
              className="absolute -inset-8 rounded-full bg-amber-300/30"
            />
            <motion.div
              initial={{ scale: 0, rotate: -180 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ delay: 0.2, type: 'spring', stiffness: 200, damping: 15 }}
              className="relative w-24 h-24 rounded-full bg-gradient-to-br from-amber-400 to-amber-600 flex items-center justify-center shadow-xl shadow-amber-200"
            >
              <PiClock className="w-12 h-12 text-white" />
            </motion.div>
          </>
        ) : isPresent ? (
          <>
            <motion.div
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 0.1, duration: 0.6 }}
              className="absolute -inset-8 rounded-full bg-emerald-100/60"
            />
            <motion.div
              animate={{ scale: [1, 1.12, 1], opacity: [0.3, 0, 0.3] }}
              transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
              className="absolute -inset-8 rounded-full bg-emerald-300/30"
            />
            <motion.div
              initial={{ scale: 0, rotate: -180 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ delay: 0.2, type: 'spring', stiffness: 200, damping: 15 }}
              className="relative w-24 h-24 rounded-full bg-gradient-to-br from-emerald-400 to-emerald-600 flex items-center justify-center shadow-xl shadow-emerald-200"
            >
              <PiCheckCircle className="w-12 h-12 text-white" />
            </motion.div>
          </>
        ) : isLate ? (
          <>
            <motion.div
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 0.1, duration: 0.6 }}
              className="absolute -inset-8 rounded-full bg-amber-100/60"
            />
            <motion.div
              animate={{ scale: [1, 1.12, 1], opacity: [0.3, 0, 0.3] }}
              transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
              className="absolute -inset-8 rounded-full bg-amber-300/30"
            />
            <motion.div
              initial={{ scale: 0, rotate: -180 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ delay: 0.2, type: 'spring', stiffness: 200, damping: 15 }}
              className="relative w-24 h-24 rounded-full bg-gradient-to-br from-amber-400 to-amber-600 flex items-center justify-center shadow-xl shadow-amber-200"
            >
              <PiClock className="w-12 h-12 text-white" />
            </motion.div>
          </>
        ) : isLocked ? (
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.1, type: 'spring', stiffness: 220, damping: 18 }}
            className="w-24 h-24 rounded-full bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center shadow-xl shadow-amber-200"
          >
            <PiLockKey className="w-12 h-12 text-white" />
          </motion.div>
        ) : isFailed ? (
          <div className="w-24 h-24 rounded-full bg-gradient-to-br from-amber-400 to-amber-600 flex items-center justify-center shadow-xl shadow-amber-200">
            <PiWarning className="w-12 h-12 text-white" />
          </div>
        ) : (
          <div className="w-24 h-24 rounded-full bg-gradient-to-br from-red-400 to-red-600 flex items-center justify-center shadow-xl shadow-red-200">
            <PiXCircle className="w-12 h-12 text-white" />
          </div>
        )}
      </div>

      {/* Tiêu đề & phụ đề */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
        className="text-center mb-8"
      >
        <h2 className={`text-2xl font-black mb-2 tracking-tight ${
          isPendingFaceReview ? 'text-amber-950' : isPresent ? 'text-emerald-950' : isLate ? 'text-amber-950' : isLocked ? 'text-amber-900' : isFailed ? 'text-amber-950' : 'text-red-950'
        }`}>
          {isPendingFaceReview
            ? 'Có mặt (Tạm tính)'
            : isPresent
            ? t('CheckinResult.titlePresent')
            : isLate
            ? t('CheckinResult.titleLate')
            : isLocked
            ? t('CheckinResult.titleLocked')
            : isFailed
            ? t('CheckinResult.titleFailed')
            : t('CheckinResult.titleAbsent')}
        </h2>
        <p className={`text-sm font-medium ${
          isPendingFaceReview ? 'text-amber-700/80' : isPresent ? 'text-emerald-700/80' : isLate ? 'text-amber-700/80' : isLocked ? 'text-amber-700/80' : isFailed ? 'text-amber-700/80' : 'text-red-700/80'
        }`}>
          {isPendingFaceReview
            ? 'Ảnh mới đang được gửi cho giảng viên đối chiếu. Bạn có thể an tâm vào lớp học.'
            : isPresent
            ? t('CheckinResult.subtitlePresent')
            : isLate
            ? t('CheckinResult.subtitleLate')
            : isLocked
            ? t('CheckinResult.subtitleLocked')
            : isFailed
            ? t('CheckinResult.subtitleFailed')
            : t('CheckinResult.subtitleAbsent')}
        </p>
      </motion.div>

      {/* ── Banner: Chờ giảng viên duyệt ảnh mới ── */}
      {isPendingFaceReview && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35 }}
          className="w-full rounded-2xl border border-amber-300 bg-amber-50 p-4 mb-4 shadow-sm"
        >
          <div className="flex items-start gap-3">
            <PiClock className="w-5 h-5 text-amber-600 mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-bold text-amber-900">
                Đang chờ giảng viên duyệt ảnh
              </p>
              <p className="text-xs text-amber-700 mt-0.5 leading-relaxed">
                Ảnh khuôn mặt mới của bạn đã được ghi nhận và gửi đến giảng viên để đối chiếu. Kết quả tạm tính là Có mặt, bạn có thể an tâm vào lớp học.
              </p>
            </div>
          </div>
        </motion.div>
      )}

      {/* ── Banner: Cảnh báo mềm GPS chưa chuẩn xác khi IP + Face đã đạt ── */}
      {isSuccess && (result.note?.includes('OUT_OF_RANGE') || result.note?.includes('GPS_MISSING')) && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="w-full rounded-2xl border border-amber-200 bg-amber-50/80 p-3.5 mb-4 shadow-sm flex items-center justify-between"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <PiNavigationArrow className="w-4 h-4 text-amber-600 shrink-0" />
            <p className="text-xs font-semibold text-amber-900 truncate">
              ⚠️ Vị trí GPS chưa chuẩn xác (IP & Khuôn mặt đã Đạt)
            </p>
          </div>
          {onOpenGpsGuide && (
            <button
              type="button"
              onClick={onOpenGpsGuide}
              className="text-xs font-bold text-blue-600 hover:text-blue-700 hover:underline shrink-0 ml-2"
            >
              Xem cách bật
            </button>
          )}
        </motion.div>
      )}

      {/* Thẻ thông tin chi tiết */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.5 }}
        className={`w-full rounded-3xl p-5 border mb-6 shadow-sm ${
          isPendingFaceReview
            ? 'bg-amber-50/70 border-amber-200/80'
            : isPresent
            ? 'bg-emerald-50/70 border-emerald-200/80'
            : isLate
            ? 'bg-amber-50/70 border-amber-200/80'
            : 'bg-red-50/70 border-red-200/80'
        }`}
      >
        <div className="space-y-4">
          {/* Môn học */}
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              isPendingFaceReview ? 'bg-amber-100' : isPresent ? 'bg-emerald-100' : isLate ? 'bg-amber-100' : 'bg-red-100'
            }`}>
              <PiBookOpen size={18} className={isPendingFaceReview ? 'text-amber-600' : isPresent ? 'text-emerald-600' : isLate ? 'text-amber-600' : 'text-red-600'} />
            </div>
            <div>
              <p className={`text-xs font-medium ${
                isPendingFaceReview ? 'text-amber-600/70' : isPresent ? 'text-emerald-600/70' : isLate ? 'text-amber-600/70' : 'text-red-400'
              }`}>{t('CheckinResult.subject')}</p>
              <p className={`text-sm font-bold ${
                isPendingFaceReview ? 'text-amber-950' : isPresent ? 'text-emerald-950' : isLate ? 'text-amber-950' : 'text-red-950'
              }`}>{result.subjectName || '—'}</p>
            </div>
          </div>

          <div className={`h-px ${isPendingFaceReview ? 'bg-amber-200/60' : isPresent ? 'bg-emerald-200/60' : isLate ? 'bg-amber-200/60' : 'bg-red-200/60'}`} />

          {/* Thời gian & Ngày */}
          <div className="grid grid-cols-2 gap-3">
            <div className="flex items-center gap-2.5">
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                isPendingFaceReview ? 'bg-amber-100/80' : isPresent ? 'bg-emerald-100/80' : isLate ? 'bg-amber-100/80' : 'bg-red-100/80'
              }`}>
                <PiClock size={15} className={isPendingFaceReview ? 'text-amber-600' : isPresent ? 'text-emerald-600' : isLate ? 'text-amber-600' : 'text-red-600'} />
              </div>
              <div>
                <p className={`text-xs font-medium ${
                  isPendingFaceReview ? 'text-amber-600/70' : isPresent ? 'text-emerald-600/70' : isLate ? 'text-amber-600/70' : 'text-red-400'
                }`}>{t('CheckinResult.time')}</p>
                <p className={`text-sm font-semibold ${
                  isPendingFaceReview ? 'text-amber-700' : isPresent ? 'text-emerald-700' : isLate ? 'text-amber-700' : 'text-red-600'
                }`}>{timestamp.time}</p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                isPendingFaceReview ? 'bg-amber-100/80' : isPresent ? 'bg-emerald-100/80' : isLate ? 'bg-amber-100/80' : 'bg-red-100/80'
              }`}>
                <PiClockCounterClockwise size={15} className={isPendingFaceReview ? 'text-amber-600' : isPresent ? 'text-emerald-600' : isLate ? 'text-amber-600' : 'text-red-600'} />
              </div>
              <div>
                <p className={`text-xs font-medium ${
                  isPendingFaceReview ? 'text-amber-600/70' : isPresent ? 'text-emerald-600/70' : isLate ? 'text-amber-600/70' : 'text-red-400'
                }`}>{t('CheckinResult.date')}</p>
                <p className={`text-sm font-semibold ${
                  isPendingFaceReview ? 'text-amber-700' : isPresent ? 'text-emerald-700' : isLate ? 'text-amber-700' : 'text-red-600'
                }`}>{timestamp.date}</p>
              </div>
            </div>
          </div>

          {/* Lý do thất bại */}
          {!isSuccess && !isPendingFaceReview && result.failureReason && (
            <>
              <div className="h-px bg-red-300/30" />
              <div className="flex items-start gap-3">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${failureInfo.bg}`}>
                  <failureInfo.icon size={18} className={failureInfo.color} />
                </div>
                <div>
                  <p className="text-xs font-medium text-red-400">{t('CheckinResult.reason')}</p>
                  <p className="text-sm font-bold text-red-700">
                    {getFailureMessage(result.failureReason)}
                  </p>
                </div>
              </div>
            </>
          )}
        </div>
      </motion.div>

      {/* ── Wi-Fi Campus Banner: hiển thị khi IP không được phép ── */}
      {result.failureReason === 'IP_NOT_ALLOWED' && (
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.55 }}
          className="w-full rounded-3xl border border-orange-200 bg-gradient-to-br from-orange-50 to-amber-50 px-5 py-4 mb-4 shadow-sm"
        >
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-100 flex items-center justify-center shrink-0 mt-0.5">
              <PiWifiHigh size={20} className="text-orange-600" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-orange-900 mb-1">
                {t('CheckinResult.wifiTitle')}
              </p>
              <p className="text-xs text-orange-700 leading-relaxed">
                {t('CheckinResult.wifiDesc')}
              </p>

            </div>
          </div>
        </motion.div>
      )}

      {/* Action buttons */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.7 }}
        className="w-full space-y-3"
      >
        {/* Khi bị giảng viên lock, khi thành công (present/late), hoặc khi chờ duyệt ảnh: ẩn nút Retry */}
        {!isSuccess && !isLocked && !isPendingFaceReview && (
          <>
            <button
              onClick={onRetry}
              className="flex items-center justify-center gap-2 w-full h-[52px] rounded-2xl bg-blue-600 text-white font-bold text-[15px] transition-all duration-300 hover:bg-blue-700 active:scale-[0.98] shadow-lg shadow-blue-200"
            >
              <PiArrowCounterClockwise size={18} />
              {t('CheckinResult.retry')}
            </button>

            {/* Sau khi đã thử quét khuôn mặt ít nhất 1 lần thất bại: hiển thị nút Đăng ký lại */}
            {faceAttempts >= 1 && onStartReRegistration && (
              <div className="space-y-1.5 pt-1">
                <button
                  type="button"
                  onClick={onStartReRegistration}
                  className="flex items-center justify-center gap-2 w-full h-[52px] rounded-2xl bg-amber-600 text-white font-bold text-[15px] transition-all duration-300 hover:bg-amber-700 active:scale-[0.98] shadow-lg shadow-amber-200"
                >
                  <PiScanSmiley size={20} />
                  Đăng ký lại khuôn mặt
                </button>
                <p className="text-center text-[12px] text-gray-500 leading-normal px-2">
                  Nếu quét mặt nhiều lần không khớp, bạn có thể đăng ký lại ảnh để gửi giảng viên xét duyệt.
                </p>
              </div>
            )}

            {/* Hướng dẫn bật GPS nếu bị lỗi GPS */}
            {onOpenGpsGuide && (result.failureReason === 'OUT_OF_RANGE' || result.failureReason === 'GPS_MISSING') && (
              <button
                type="button"
                onClick={onOpenGpsGuide}
                className="text-xs text-blue-600 hover:text-blue-700 hover:underline font-semibold block text-center w-full py-1"
              >
                Vị trí chưa chính xác? Xem hướng dẫn cài đặt GPS
              </button>
            )}
          </>
        )}

        <Link
          href="/student/history"
          className={`flex items-center justify-center gap-2 w-full h-[52px] rounded-2xl font-bold text-[15px] transition-all duration-300 active:scale-[0.98] ${
            isSuccess || isPendingFaceReview
              ? 'border-2 border-blue-500 text-blue-600 hover:bg-blue-50'
              : 'border border-gray-200 text-gray-500 hover:bg-gray-50'
          }`}
        >
          <PiClockCounterClockwise size={18} />
          {t('CheckinResult.backToHistory')}
        </Link>
      </motion.div>

      {/* Confetti khi success (present hoặc late) và không phải pending face review */}
      {isSuccess && !isPendingFaceReview && (
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          {[
            { startX: -100, endX: -150, color: isLate ? 'bg-amber-400' : 'bg-emerald-400' },
            { startX: 80, endX: 120, color: 'bg-blue-400' },
            { startX: -40, endX: -60, color: 'bg-yellow-400' },
            { startX: 120, endX: 150, color: isLate ? 'bg-orange-400' : 'bg-pink-400' },
            { startX: -80, endX: -110, color: 'bg-purple-400' },
            { startX: 50, endX: 70, color: isLate ? 'bg-amber-300' : 'bg-emerald-300' },
          ].map((p, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 200, x: p.startX }}
              animate={{ opacity: [0, 1, 0], y: -100, x: p.endX }}
              transition={{ delay: 0.5 + i * 0.15, duration: 1.8, ease: 'easeOut' }}
              className={`absolute left-1/2 top-1/2 w-2 h-2 rounded-full ${p.color}`}
            />
          ))}
        </div>
      )}
    </motion.div>
  );
}
