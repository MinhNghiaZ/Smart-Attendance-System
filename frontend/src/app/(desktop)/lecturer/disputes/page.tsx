"use client";
import { useState } from 'react';
import { PiScales, PiClock, PiCheckCircle, PiXCircle } from 'react-icons/pi';
import clsx from 'clsx';
import DisputesTable from './_components/DisputesTable';
import DisputeDetailPanel from './_components/DisputeDetailPanel';
import { MOCK_DISPUTES } from './_utils';
import type { Dispute, DisputeStatus } from './_types';
import { useLanguage } from '@/context/LanguageContext';

export default function LecturerDisputesPage() {
  const { language } = useLanguage();
  const [disputes, setDisputes] = useState(MOCK_DISPUTES);
  const [selectedDispute, setSelectedDispute] = useState<Dispute | null>(null);
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const [filterStatus, setFilterStatus] = useState<DisputeStatus | 'all'>('all');

  const openPanel = (dispute: Dispute) => {
    setSelectedDispute(dispute);
    setIsPanelOpen(true);
  };

  const closePanel = () => {
    setIsPanelOpen(false);
    setTimeout(() => setSelectedDispute(null), 300);
  };

  const handleApprove = (id: string) => {
    setDisputes((prev) => prev.map((d) => d.id === id ? { ...d, status: 'approved' as const } : d));
    closePanel();
  };

  const handleReject = (id: string) => {
    setDisputes((prev) => prev.map((d) => d.id === id ? { ...d, status: 'rejected' as const } : d));
    closePanel();
  };

  const filteredDisputes = filterStatus === 'all' ? disputes : disputes.filter((d) => d.status === filterStatus);

  const counts = {
    all: disputes.length,
    pending: disputes.filter((d) => d.status === 'pending').length,
    approved: disputes.filter((d) => d.status === 'approved').length,
    rejected: disputes.filter((d) => d.status === 'rejected').length,
  };

  const tabs = [
    { key: 'all' as const, label: language === 'vi' ? 'Tất cả' : 'All', icon: PiScales, count: counts.all },
    { key: 'pending' as const, label: language === 'vi' ? 'Chờ duyệt' : 'Pending', icon: PiClock, count: counts.pending },
    { key: 'approved' as const, label: language === 'vi' ? 'Đã duyệt' : 'Approved', icon: PiCheckCircle, count: counts.approved },
    { key: 'rejected' as const, label: language === 'vi' ? 'Từ chối' : 'Rejected', icon: PiXCircle, count: counts.rejected },
  ];

  return (
    <div className="h-full flex flex-col gap-6 relative">
      {/* Page Header */}
      <div className="animate-fade-in-up shrink-0">
        <h1 className="font-heading text-3xl font-bold text-text-primary tracking-tight">
          {language === 'vi' ? 'Khiếu nại Điểm danh' : 'Attendance Disputes'}
        </h1>
        <p className="text-text-muted text-sm mt-1">
          {language === 'vi' ? 'Xem xét và xử lý các yêu cầu khiếu nại điểm danh từ sinh viên' : 'Review and resolve attendance dispute requests from students'}
        </p>
      </div>

      {/* Filter Tabs */}
      <div className="flex gap-2 animate-fade-in-up">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = filterStatus === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => setFilterStatus(tab.key)}
              className={clsx(
                "flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-semibold trans-all border",
                isActive
                  ? "text-white shadow-lg"
                  : "bg-surface-card border-surface-border text-text-muted hover:bg-surface-card-hover"
              )}
              style={isActive ? { background: 'linear-gradient(135deg, #0d9488, #0f766e)', borderColor: 'transparent', boxShadow: '0 4px 12px rgba(13, 148, 136, 0.25)' } : undefined}
            >
              <Icon size={16} />
              {tab.label}
              <span className={clsx(
                "px-1.5 py-0.5 rounded-md text-[10px] font-bold",
                isActive ? "bg-white/20 text-white" : "bg-surface-bg text-text-muted"
              )}>
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Table */}
      <DisputesTable disputes={filteredDisputes} onViewDispute={openPanel} />

      {/* Detail Panel */}
      <DisputeDetailPanel
        dispute={selectedDispute}
        isOpen={isPanelOpen}
        onClose={closePanel}
        onApprove={handleApprove}
        onReject={handleReject}
      />
    </div>
  );
}
