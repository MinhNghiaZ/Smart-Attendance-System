"use client";
import { PiX, PiCheckCircle, PiXCircle, PiWarning, PiCalendarBlank, PiUser, PiClock } from 'react-icons/pi';
import clsx from 'clsx';
import type { Dispute } from '../_types';
import { useLanguage } from '@/context/LanguageContext';

interface Props {
  dispute: Dispute | null;
  isOpen: boolean;
  onClose: () => void;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
}

export default function DisputeDetailPanel({ dispute, isOpen, onClose, onApprove, onReject }: Props) {
  const { language } = useLanguage();

  if (!dispute) return null;

  return (
    <>
      {/* Overlay */}
      <div
        className={clsx(
          "fixed inset-0 bg-black/30 backdrop-blur-sm z-40 trans-all",
          isOpen ? "opacity-100" : "opacity-0 pointer-events-none"
        )}
        onClick={onClose}
      />

      {/* Panel */}
      <div className={clsx(
        "fixed top-0 right-0 h-full w-full max-w-lg bg-surface-card border-l border-surface-border z-50 trans-all shadow-2xl flex flex-col",
        isOpen ? "translate-x-0" : "translate-x-full"
      )}>
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-surface-border">
          <h2 className="font-heading text-lg font-bold text-text-primary">
            {language === 'vi' ? 'Chi tiết khiếu nại' : 'Dispute Details'}
          </h2>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-surface-card-hover text-text-muted trans-all">
            <PiX size={20} />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar">
          {/* Student Info */}
          <div className="flex items-center gap-4 p-4 rounded-2xl bg-surface-bg border border-surface-border">
            <div className="w-12 h-12 rounded-xl flex items-center justify-center text-white font-bold"
                 style={{ background: 'linear-gradient(135deg, #0d9488, #0f766e)' }}>
              <PiUser size={22} />
            </div>
            <div>
              <h3 className="text-base font-bold text-text-primary">{dispute.studentName}</h3>
              <p className="text-xs text-text-muted">{dispute.mssv} • {dispute.classId} - {dispute.className}</p>
            </div>
          </div>

          {/* Session Info */}
          <div className="grid grid-cols-2 gap-4">
            <div className="p-4 rounded-2xl bg-surface-bg border border-surface-border">
              <div className="flex items-center gap-2 mb-1">
                <PiCalendarBlank size={14} className="text-text-muted" />
                <span className="text-[10px] uppercase tracking-wider font-semibold text-text-muted">
                  {language === 'vi' ? 'Buổi học' : 'Session Date'}
                </span>
              </div>
              <p className="text-sm font-bold text-text-primary">{dispute.sessionDate}</p>
            </div>
            <div className="p-4 rounded-2xl bg-surface-bg border border-surface-border">
              <div className="flex items-center gap-2 mb-1">
                <PiClock size={14} className="text-text-muted" />
                <span className="text-[10px] uppercase tracking-wider font-semibold text-text-muted">
                  {language === 'vi' ? 'Ngày gửi' : 'Submitted'}
                </span>
              </div>
              <p className="text-sm font-bold text-text-primary">{dispute.submittedAt}</p>
            </div>
          </div>

          {/* Original Status */}
          <div className="p-4 rounded-2xl bg-surface-bg border border-surface-border">
            <span className="text-[10px] uppercase tracking-wider font-semibold text-text-muted">
              {language === 'vi' ? 'Trạng thái hiện tại (gốc)' : 'Current Status (original)'}
            </span>
            <div className="mt-2">
              <span className={clsx(
                "px-3 py-1 rounded-full text-xs font-semibold border",
                dispute.originalStatus === 'absent' ? 'bg-red-500/10 text-red-500 border-red-500/20' : 'bg-amber-500/10 text-amber-600 border-amber-500/20'
              )}>
                {dispute.originalStatus === 'absent' ? (language === 'vi' ? 'Vắng mặt (Absent)' : 'Absent') : (language === 'vi' ? 'Đi trễ (Late)' : 'Late')}
              </span>
            </div>
          </div>

          {/* Reason */}
          <div>
            <h4 className="text-xs font-semibold text-text-muted uppercase tracking-wider mb-2">
              {language === 'vi' ? 'Lý do khiếu nại' : 'Dispute Reason'}
            </h4>
            <div className="p-4 rounded-2xl bg-surface-bg border border-surface-border">
              <p className="text-sm text-text-primary leading-relaxed">{dispute.reason}</p>
            </div>
          </div>

          {/* Evidence */}
          {dispute.evidenceUrl && (
            <div>
              <h4 className="text-xs font-semibold text-text-muted uppercase tracking-wider mb-2">
                {language === 'vi' ? 'Bằng chứng đính kèm' : 'Attached Evidence'}
              </h4>
              <div className="p-4 rounded-2xl bg-surface-bg border border-surface-border flex items-center gap-3">
                <div className="w-16 h-16 rounded-xl bg-surface-border flex items-center justify-center text-text-muted">
                  📷
                </div>
                <div>
                  <p className="text-sm font-semibold text-teal-600">{language === 'vi' ? 'Ảnh chụp màn hình' : 'Screenshot'}</p>
                  <p className="text-[11px] text-text-muted">{language === 'vi' ? 'Nhấn để xem ảnh lớn' : 'Click to view full size'}</p>
                </div>
              </div>
            </div>
          )}

          {/* Current Status */}
          <div className="flex items-start gap-2 p-4 rounded-2xl border" style={{
            background: dispute.status === 'pending' ? 'rgba(245, 158, 11, 0.05)' : dispute.status === 'approved' ? 'rgba(16, 185, 129, 0.05)' : 'rgba(239, 68, 68, 0.05)',
            borderColor: dispute.status === 'pending' ? 'rgba(245, 158, 11, 0.2)' : dispute.status === 'approved' ? 'rgba(16, 185, 129, 0.2)' : 'rgba(239, 68, 68, 0.2)',
          }}>
            <PiWarning size={16} className={clsx(
              "flex-shrink-0 mt-0.5",
              dispute.status === 'pending' ? "text-amber-600" : dispute.status === 'approved' ? "text-emerald-600" : "text-red-500"
            )} />
            <p className="text-xs font-medium" style={{
              color: dispute.status === 'pending' ? '#d97706' : dispute.status === 'approved' ? '#059669' : '#dc2626',
            }}>
              {dispute.status === 'pending'
                ? (language === 'vi' ? 'Khiếu nại đang chờ xử lý. Nếu phê duyệt, trạng thái sẽ chuyển thành "Có phép (Excused)".' : 'Dispute is pending review. If approved, status will change to "Excused".')
                : dispute.status === 'approved'
                  ? (language === 'vi' ? 'Khiếu nại đã được phê duyệt. Trạng thái đã chuyển thành "Có phép (Excused)".' : 'Dispute has been approved. Status changed to "Excused".')
                  : (language === 'vi' ? 'Khiếu nại đã bị từ chối. Trạng thái giữ nguyên.' : 'Dispute has been rejected. Status unchanged.')}
            </p>
          </div>
        </div>

        {/* Footer Actions */}
        {dispute.status === 'pending' && (
          <div className="p-6 border-t border-surface-border flex gap-3">
            <button
              onClick={() => onReject(dispute.id)}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-2xl border border-red-500/20 text-red-500 font-semibold text-sm hover:bg-red-500/5 trans-all"
            >
              <PiXCircle size={18} />
              {language === 'vi' ? 'Từ chối' : 'Reject'}
            </button>
            <button
              onClick={() => onApprove(dispute.id)}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-2xl text-white font-semibold text-sm trans-all hover:-translate-y-0.5 hover:shadow-lg"
              style={{ background: 'linear-gradient(135deg, #10b981, #059669)', boxShadow: '0 4px 12px rgba(16, 185, 129, 0.25)' }}
            >
              <PiCheckCircle size={18} />
              {language === 'vi' ? 'Phê duyệt' : 'Approve'}
            </button>
          </div>
        )}
      </div>
    </>
  );
}
