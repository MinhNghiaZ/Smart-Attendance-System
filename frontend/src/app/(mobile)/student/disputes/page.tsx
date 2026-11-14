'use client';

import { useState, useMemo } from 'react';
import {
  PiChatTeardropDots,
  PiClock,
  PiCheckCircle,
  PiXCircle,
  PiPlusCircle,
  PiSpinnerGap,
  PiCaretRight,
  PiCalendarBlank,
  PiBookOpen,
  PiX,
  PiChatCenteredText,
  PiWarningCircle,
  PiCheckBold,
} from 'react-icons/pi';
import { useTranslations, useLocale } from 'next-intl';
import { useLanguage } from '@/context/LanguageContext';
import { useDisputes, useSubmitDispute } from '@/lib/api/hooks/disputes';
import { useStudentAttendanceHistory } from '@/lib/api/hooks/attendance';
import { Dispute } from '@/lib/types/api';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';

type FilterType = 'all' | 'pending' | 'approved' | 'rejected';

export default function StudentDisputesPage() {
  const t = useTranslations('Student.DisputesPage');
  const tCommon = useTranslations('Common');
  const locale = useLocale();
  const { setLanguage } = useLanguage();

  const [activeFilter, setActiveFilter] = useState<FilterType>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedAttendanceId, setSelectedAttendanceId] = useState('');
  const [reason, setReason] = useState('');

  // Lấy danh sách khiếu nại từ backend
  const { data: disputesResponse, isLoading: isLoadingDisputes } = useDisputes(1, 100);
  const disputes: Dispute[] = disputesResponse?.data || [];

  // Lấy lịch sử điểm danh để chọn buổi học khiếu nại
  const { data: attendanceHistory = [], isLoading: isLoadingHistory } = useStudentAttendanceHistory();

  const submitDisputeMutation = useSubmitDispute();

  // Danh sách các buổi học vắng hoặc trễ có thể khiếu nại
  const eligibleSessions = useMemo(() => {
    // Tập hợp attendanceId đã có khiếu nại pending
    const pendingAttendanceIds = new Set(
      disputes
        .filter((d) => (d.status || '').toLowerCase() === 'pending')
        .map((d) => d.attendanceId)
    );

    return attendanceHistory.filter(
      (item: any) =>
        (item.status === 'absent' || item.status === 'late') &&
        !pendingAttendanceIds.has(item.id)
    );
  }, [attendanceHistory, disputes]);

  // Thống kê nhanh
  const stats = useMemo(() => {
    const total = disputes.length;
    const pending = disputes.filter(
      (d) => (d.status || '').toLowerCase() === 'pending'
    ).length;
    const resolved = disputes.filter((d) => {
      const s = (d.status || '').toLowerCase();
      return s === 'approved' || s === 'rejected';
    }).length;
    return { total, pending, resolved };
  }, [disputes]);

  // Lọc theo tab
  const filteredDisputes = useMemo(() => {
    if (activeFilter === 'all') return disputes;
    return disputes.filter(
      (d) => (d.status || '').toLowerCase() === activeFilter
    );
  }, [disputes, activeFilter]);

  // Xử lý gửi khiếu nại
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedAttendanceId) {
      toast.error(t('fillRequired'));
      return;
    }

    if (!reason.trim() || reason.trim().length < 10) {
      toast.error(t('fillRequired'));
      return;
    }

    try {
      await submitDisputeMutation.mutateAsync({
        attendanceId: selectedAttendanceId,
        reason: reason.trim(),
      });
      toast.success(t('submitSuccess'));
      setIsModalOpen(false);
      setSelectedAttendanceId('');
      setReason('');
    } catch (err: any) {
      const msg = err?.response?.data?.message || t('submitError');
      toast.error(msg);
    }
  };

  const getStatusBadge = (status: string) => {
    const s = (status || '').toLowerCase();
    if (s === 'approved') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 shadow-xs">
          <PiCheckCircle className="w-3.5 h-3.5 text-emerald-600" />
          {t('filterApproved')}
        </span>
      );
    }
    if (s === 'rejected') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-200 shadow-xs">
          <PiXCircle className="w-3.5 h-3.5 text-rose-600" />
          {t('filterRejected')}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200 shadow-xs">
        <PiClock className="w-3.5 h-3.5 text-amber-600" />
        {t('filterPending')}
      </span>
    );
  };

  return (
    <div className="min-h-dvh bg-surface-bg pb-24 text-text-primary transition-colors duration-200">
      {/* Header Gradient EIU */}
      <div
        className="px-5 pt-12 pb-12 shadow-sm"
        style={{
          background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
          borderRadius: '0 0 1.5rem 1.5rem',
        }}
      >
        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-heading text-xl font-bold text-white tracking-tight flex items-center gap-2">
              <PiChatTeardropDots className="w-6 h-6 text-blue-200" />
              {t('title')}
            </h1>
            <p className="text-xs text-blue-100 mt-1 max-w-[280px] leading-relaxed">
              {t('subtitle')}
            </p>
          </div>

          {/* Nút đổi ngôn ngữ */}
          <button
            onClick={() => setLanguage(locale === 'vi' ? 'en' : 'vi')}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 backdrop-blur-sm transition-colors hover:bg-white/25 overflow-hidden cursor-pointer shrink-0"
            title={locale === 'vi' ? 'Switch to English' : 'Chuyển sang Tiếng Việt'}
            aria-label="Đổi ngôn ngữ"
          >
            <img
              src={locale === 'vi' ? '/flag-vn.svg' : '/flag-uk.svg'}
              alt={locale === 'vi' ? 'Tiếng Việt' : 'English'}
              className="h-5 w-7 object-cover rounded shadow-sm"
            />
          </button>
        </div>

        {/* 3 Thẻ thống kê tóm tắt nhanh */}
        <div className="grid grid-cols-3 gap-2.5 mt-5">
          <div className="bg-white/15 backdrop-blur-md rounded-xl p-2.5 text-center text-white border border-white/15">
            <div className="text-lg font-bold leading-tight">{stats.total}</div>
            <div className="text-[10px] text-blue-100 font-medium mt-0.5">{t('statTotal')}</div>
          </div>
          <div className="bg-white/15 backdrop-blur-md rounded-xl p-2.5 text-center text-white border border-white/15">
            <div className="text-lg font-bold leading-tight text-amber-300">{stats.pending}</div>
            <div className="text-[10px] text-blue-100 font-medium mt-0.5">{t('statPending')}</div>
          </div>
          <div className="bg-white/15 backdrop-blur-md rounded-xl p-2.5 text-center text-white border border-white/15">
            <div className="text-lg font-bold leading-tight text-emerald-300">{stats.resolved}</div>
            <div className="text-[10px] text-blue-100 font-medium mt-0.5">{t('statResolved')}</div>
          </div>
        </div>
      </div>

      {/* Main Content Container */}
      <div className="px-5 -mt-4 space-y-4">
        {/* Nút CTA Tạo khiếu nại mới */}
        <button
          id="create-dispute-btn"
          type="button"
          onClick={() => setIsModalOpen(true)}
          className="w-full py-3.5 px-4 rounded-2xl bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white font-bold text-xs shadow-lg shadow-blue-500/25 transition-all flex items-center justify-center gap-2 cursor-pointer"
        >
          <PiPlusCircle className="w-5 h-5 text-amber-300" />
          <span>{t('btnCreateDispute')}</span>
        </button>

        {/* Tabs Lọc trạng thái */}
        <div className="flex p-1 bg-surface-card rounded-xl border border-surface-border shadow-xs">
          {(['all', 'pending', 'approved', 'rejected'] as FilterType[]).map((tab) => {
            const isActive = activeFilter === tab;
            const labelMap: Record<FilterType, string> = {
              all: t('filterAll'),
              pending: t('filterPending'),
              approved: t('filterApproved'),
              rejected: t('filterRejected'),
            };

            return (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveFilter(tab)}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-text-muted hover:text-text-primary'
                }`}
              >
                {labelMap[tab]}
              </button>
            );
          })}
        </div>

        {/* Danh sách khiếu nại */}
        {isLoadingDisputes ? (
          <div className="py-12 flex flex-col items-center justify-center text-text-muted gap-2">
            <PiSpinnerGap className="w-7 h-7 animate-spin text-blue-600" />
            <p className="text-xs">{tCommon('loading')}</p>
          </div>
        ) : filteredDisputes.length === 0 ? (
          <div className="bg-surface-card rounded-2xl border border-surface-border p-8 text-center shadow-xs">
            <div className="w-12 h-12 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mx-auto mb-3">
              <PiChatTeardropDots className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-text-primary">{t('emptyTitle')}</h3>
            <p className="text-xs text-text-muted mt-1 leading-relaxed max-w-[280px] mx-auto">
              {t('emptyDesc')}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredDisputes.map((dispute) => {
              const displayTitle = dispute.className || dispute.classId || t('defaultSessionTitle');
              const subjectCode = dispute.classId ? `[${dispute.classId}]` : '';

              return (
                <div
                  key={dispute.id}
                  className="bg-surface-card rounded-2xl border border-surface-border p-4 shadow-xs space-y-3 transition-all hover:border-blue-200"
                >
                  {/* Header Card */}
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 text-xs font-bold text-text-primary">
                        <PiBookOpen className="w-4 h-4 text-blue-600 shrink-0" />
                        <span className="line-clamp-1">{displayTitle}</span>
                        {subjectCode && (
                          <span className="text-[11px] text-text-muted font-normal shrink-0">
                            {subjectCode}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 text-[11px] text-text-muted mt-1">
                        <PiCalendarBlank className="w-3.5 h-3.5" />
                        <span>
                          {t('sessionDate')}:{' '}
                          <b className="text-text-primary font-medium">
                            {dispute.sessionDate || '—'}
                          </b>
                        </span>
                        {dispute.originalStatus && (
                          <span className="ml-1.5 px-1.5 py-0.2 rounded text-[10px] bg-slate-100 text-slate-700">
                            {t('originalStatus')}{' '}
                            {dispute.originalStatus === 'late'
                              ? tCommon('status_late')
                              : tCommon('status_absent')}
                          </span>
                        )}
                      </div>
                    </div>
                    {getStatusBadge(dispute.status)}
                  </div>

                  {/* Lý do khiếu nại */}
                  <div className="p-3 bg-surface-bg rounded-xl text-xs text-slate-700 leading-relaxed border border-surface-border/50">
                    <p className="font-semibold text-slate-900 mb-0.5">{t('reasonLabel')}</p>
                    <p className="text-slate-700 whitespace-pre-wrap">{dispute.reason}</p>
                  </div>

                  {/* Phản hồi của giảng viên (nếu có) */}
                  {dispute.lecturerNote && (
                    <div className="p-3 bg-blue-50/70 border border-blue-200/60 rounded-xl text-xs space-y-1">
                      <div className="flex items-center gap-1.5 font-bold text-blue-900">
                        <PiChatCenteredText className="w-4 h-4 text-blue-700 shrink-0" />
                        <span>{t('lecturerFeedback')}</span>
                      </div>
                      <p className="text-blue-950 leading-relaxed pl-5 whitespace-pre-wrap">
                        {dispute.lecturerNote}
                      </p>
                    </div>
                  )}

                  {/* Footer Card */}
                  <div className="flex items-center justify-between text-[11px] text-text-muted pt-1 border-t border-surface-border/40">
                    <span>
                      {t('submittedAt')}: {dispute.submittedAt || new Date(dispute.createdAt).toLocaleDateString(locale === 'en' ? 'en-US' : 'vi-VN')}
                    </span>
                    {dispute.evidenceUrl && (
                      <a
                        href={dispute.evidenceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-blue-600 hover:underline font-medium text-[11px]"
                      >
                        {t('viewEvidence')} ↗
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal Tạo khiếu nại mới */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/60 backdrop-blur-sm">
            <div className="absolute inset-0" onClick={() => setIsModalOpen(false)} />

            <motion.div
              initial={{ opacity: 0, y: 50, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 50, scale: 0.96 }}
              className="relative w-full max-w-[440px] bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden z-10 max-h-[92vh] flex flex-col pb-4 sm:pb-0"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header Modal */}
              <div className="p-4 bg-gradient-to-r from-blue-600 to-indigo-600 text-white flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-white/20 flex items-center justify-center">
                    <PiChatTeardropDots className="w-4 h-4 text-white" />
                  </div>
                  <h3 className="text-sm font-bold">{t('modalTitle')}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  <PiX className="w-4 h-4" />
                </button>
              </div>

              {/* Form Body */}
              <form onSubmit={handleSubmit} className="p-4 sm:p-5 overflow-y-auto space-y-4">
                {/* Chọn buổi học */}
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    {t('selectSession')}
                  </label>

                  {isLoadingHistory ? (
                    <div className="py-3 flex items-center justify-center text-xs text-text-muted gap-2 bg-slate-50 rounded-xl border border-slate-200">
                      <PiSpinnerGap className="w-4 h-4 animate-spin text-blue-600" />
                      {tCommon('loading')}
                    </div>
                  ) : eligibleSessions.length === 0 ? (
                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-start gap-2">
                      <PiWarningCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <span>{t('noEligibleSessions')}</span>
                    </div>
                  ) : (
                    <select
                      id="session-select"
                      value={selectedAttendanceId}
                      onChange={(e) => setSelectedAttendanceId(e.target.value)}
                      className="w-full py-2.5 px-3 rounded-xl border border-slate-300 text-xs bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition-all cursor-pointer"
                      required
                    >
                      <option value="">{t('selectSessionPlaceholder')}</option>
                      {eligibleSessions.map((item: any) => {
                        const statusLabel =
                          item.status === 'late'
                            ? `(${tCommon('status_late')})`
                            : `(${tCommon('status_absent')})`;
                        return (
                          <option key={item.id} value={item.id}>
                            {item.date} - {item.subject_name} {statusLabel}
                          </option>
                        );
                      })}
                    </select>
                  )}
                </div>

                {/* Lý do khiếu nại */}
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    {t('reasonLabel')}
                  </label>
                  <textarea
                    id="dispute-reason-textarea"
                    rows={4}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder={t('reasonPlaceholder')}
                    className="w-full p-3 rounded-xl border border-slate-300 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition-all resize-none"
                    required
                  />
                  <div className="flex justify-between items-center mt-1 text-[11px] text-slate-500">
                    <span>{t('minChars')}</span>
                    <span className={reason.length < 10 ? 'text-amber-600 font-medium' : 'text-emerald-600'}>
                      {t('charCount', { count: reason.length })}
                    </span>
                  </div>
                </div>

                {/* Footer Buttons */}
                <div className="pt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="flex-1 py-2.5 px-3 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    {t('btnCancel')}
                  </button>

                  <button
                    id="submit-dispute-btn"
                    type="submit"
                    disabled={submitDisputeMutation.isPending || !selectedAttendanceId || reason.length < 10}
                    className="flex-1 py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold shadow-md shadow-blue-500/20 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {submitDisputeMutation.isPending && (
                      <PiSpinnerGap className="w-4 h-4 animate-spin" />
                    )}
                    <span>{submitDisputeMutation.isPending ? t('submitting') : t('btnSubmit')}</span>
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
