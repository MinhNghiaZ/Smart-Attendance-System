"use client";
import { PiClock, PiCheckCircle, PiXCircle, PiEye } from 'react-icons/pi';
import clsx from 'clsx';
import type { Dispute } from '../_types';
import { useLanguage } from '@/context/LanguageContext';

interface Props {
  disputes: Dispute[];
  onViewDispute: (dispute: Dispute) => void;
}

export default function DisputesTable({ disputes, onViewDispute }: Props) {
  const { language } = useLanguage();

  const getStatusBadge = (status: Dispute['status']) => {
    switch (status) {
      case 'pending': return { label: language === 'vi' ? 'Chờ duyệt' : 'Pending', icon: PiClock, cls: 'bg-amber-500 text-white shadow-sm shadow-amber-200/50' };
      case 'approved': return { label: language === 'vi' ? 'Đã duyệt' : 'Approved', icon: PiCheckCircle, cls: 'bg-emerald-600 text-white shadow-sm shadow-emerald-200/50' };
      case 'rejected': return { label: language === 'vi' ? 'Từ chối' : 'Rejected', icon: PiXCircle, cls: 'bg-red-500 text-white shadow-sm shadow-red-200/50' };
    }
  };

  return (
    <div className="bg-surface-card rounded-2xl border border-surface-border trans-color animate-fade-in-up overflow-hidden flex-1 flex flex-col min-h-0">
      <div className="overflow-auto custom-scrollbar flex-1">
        <table className="w-full relative">
          <thead className="sticky top-0 z-10 bg-surface-input">
            <tr className="border-b border-surface-border">
              <th className="text-left px-5 py-4 text-[11px] uppercase tracking-wider font-semibold text-text-muted">{language === 'vi' ? 'Sinh viên' : 'Student'}</th>
              <th className="text-left px-5 py-4 text-[11px] uppercase tracking-wider font-semibold text-text-muted">{language === 'vi' ? 'Lớp' : 'Class'}</th>
              <th className="text-left px-5 py-4 text-[11px] uppercase tracking-wider font-semibold text-text-muted">{language === 'vi' ? 'Buổi học' : 'Session'}</th>
              <th className="text-left px-5 py-4 text-[11px] uppercase tracking-wider font-semibold text-text-muted">{language === 'vi' ? 'Lý do' : 'Reason'}</th>
              <th className="text-left px-5 py-4 text-[11px] uppercase tracking-wider font-semibold text-text-muted">{language === 'vi' ? 'TT gốc' : 'Original'}</th>
              <th className="text-left px-5 py-4 text-[11px] uppercase tracking-wider font-semibold text-text-muted">{language === 'vi' ? 'Trạng thái' : 'Status'}</th>
              <th className="text-right px-5 py-4 text-[11px] uppercase tracking-wider font-semibold text-text-muted">{language === 'vi' ? 'Thao tác' : 'Action'}</th>
            </tr>
          </thead>
          <tbody>
            {disputes.map((dispute, idx) => {
              const badge = getStatusBadge(dispute.status);
              const BadgeIcon = badge.icon;
              return (
                <tr key={dispute.id} className={clsx(
                  "trans-color hover:bg-surface-card-hover",
                  idx < disputes.length - 1 && "border-b border-surface-border/50"
                )}>
                  <td className="px-5 py-4">
                    <div>
                      <p className="text-sm font-semibold text-text-primary">{dispute.studentName}</p>
                      <p className="text-[11px] text-text-muted font-mono">{dispute.mssv}</p>
                    </div>
                  </td>
                  <td className="px-5 py-4">
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-teal-500/10 text-teal-600 border border-teal-500/20">
                      {dispute.classId}
                    </span>
                  </td>
                  <td className="px-5 py-4">
                    <p className="text-sm text-text-secondary">{dispute.sessionDate}</p>
                    <p className="text-[10px] text-text-muted">{language === 'vi' ? 'Gửi' : 'Sent'}: {dispute.submittedAt}</p>
                  </td>
                  <td className="px-5 py-4 max-w-[250px]">
                    <p className="text-xs text-text-secondary line-clamp-2">{dispute.reason}</p>
                    {dispute.evidenceUrl && (
                      <span className="text-[10px] text-teal-600 font-semibold mt-0.5 inline-block">
                        📎 {language === 'vi' ? 'Có bằng chứng' : 'Has evidence'}
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-4">
                    <span className={clsx(
                      "px-2 py-0.5 rounded-md text-[10px] font-semibold border",
                      dispute.originalStatus === 'absent' ? 'bg-red-500/10 text-red-500 border-red-500/20' : 'bg-amber-500/10 text-amber-600 border-amber-500/20'
                    )}>
                      {dispute.originalStatus === 'absent' ? (language === 'vi' ? 'Vắng' : 'Absent') : (language === 'vi' ? 'Trễ' : 'Late')}
                    </span>
                  </td>
                  <td className="px-5 py-4">
                    <span className={clsx(
                      "inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[10px] font-semibold whitespace-nowrap trans-all hover:-translate-y-0.5",
                      badge.cls
                    )}>
                      <BadgeIcon size={10} />
                      {badge.label}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-right">
                    <button
                      onClick={() => onViewDispute(dispute)}
                      className="p-2 rounded-xl text-text-muted hover:text-teal-600 hover:bg-teal-500/10 trans-all"
                      title={language === 'vi' ? 'Xem chi tiết' : 'View details'}
                    >
                      <PiEye size={16} />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
