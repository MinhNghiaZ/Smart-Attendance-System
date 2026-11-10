"use client";
import { useState, useMemo, useEffect } from 'react';
import {
  PiScales,
  PiClock,
  PiCheckCircle,
  PiXCircle,
  PiMagnifyingGlass,
} from 'react-icons/pi';
import clsx from 'clsx';
import toast from 'react-hot-toast';
import DisputesTable from './_components/DisputesTable';
import DisputeDetailPanel from './_components/DisputeDetailPanel';
import type { Dispute, DisputeStatus } from './_types';
import { useTranslations, useLocale } from 'next-intl';
import { useDisputes, useResolveDispute } from '@/lib/api/hooks/disputes';

export default function LecturerDisputesPage() {
  const t = useTranslations('Lecturer.DisputesPage');
  const locale = useLocale();
  const [selectedDisputeId, setSelectedDisputeId] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<DisputeStatus | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const { data: disputesRes, isLoading } = useDisputes(1, 100);
  const disputes = useMemo(
    () => ((disputesRes?.data || []) as unknown as Dispute[]),
    [disputesRes?.data]
  );
  const resolveMutation = useResolveDispute();

  const filteredDisputes = useMemo(() => {
    return disputes.filter((d) => {
      if (
        filterStatus !== 'all' &&
        d.status?.toLowerCase() !== filterStatus.toLowerCase()
      ) {
        return false;
      }
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        d.studentName?.toLowerCase().includes(q) ||
        d.mssv?.toLowerCase().includes(q) ||
        d.classId?.toLowerCase().includes(q) ||
        d.className?.toLowerCase().includes(q) ||
        d.reason?.toLowerCase().includes(q)
      );
    });
  }, [disputes, filterStatus, searchQuery]);

  // Auto-select first pending dispute (or first available dispute) on initial load
  useEffect(() => {
    if (!selectedDisputeId && filteredDisputes.length > 0) {
      const firstPending = filteredDisputes.find(
        (d) => d.status?.toLowerCase() === 'pending'
      );
      setSelectedDisputeId((firstPending || filteredDisputes[0]).id);
    }
  }, [filteredDisputes, selectedDisputeId]);

  const selectedDispute = useMemo(
    () => disputes.find((d) => d.id === selectedDisputeId) || null,
    [disputes, selectedDisputeId]
  );

  const handleApprove = async (id: string, lecturerNote?: string) => {
    try {
      await resolveMutation.mutateAsync({ id, status: 'APPROVED', lecturerNote });
      toast.success(
        locale === 'vi'
          ? 'Đã chấp thuận yêu cầu xem xét và chuyển trạng thái sang Vắng có phép'
          : 'Request approved and attendance updated to Excused absence'
      );
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message ||
          (locale === 'vi' ? 'Không thể xử lý yêu cầu xem xét' : 'Could not process review request')
      );
    }
  };

  const handleReject = async (id: string, lecturerNote?: string) => {
    try {
      await resolveMutation.mutateAsync({ id, status: 'REJECTED', lecturerNote });
      toast.success(
        locale === 'vi' ? 'Đã từ chối yêu cầu xem xét' : 'Request rejected'
      );
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message ||
          (locale === 'vi' ? 'Không thể xử lý yêu cầu xem xét' : 'Could not process review request')
      );
    }
  };

  const counts = useMemo(
    () => ({
      all: disputes.length,
      pending: disputes.filter((d) => d.status?.toLowerCase() === 'pending').length,
      approved: disputes.filter((d) => d.status?.toLowerCase() === 'approved').length,
      rejected: disputes.filter((d) => d.status?.toLowerCase() === 'rejected').length,
    }),
    [disputes]
  );

  const tabs = [
    { key: 'all' as const, label: t('all'), icon: PiScales, count: counts.all, dot: '' },
    { key: 'pending' as const, label: t('pending'), icon: PiClock, count: counts.pending, dot: 'bg-amber-500' },
    { key: 'approved' as const, label: t('approved'), icon: PiCheckCircle, count: counts.approved, dot: 'bg-emerald-500' },
    { key: 'rejected' as const, label: t('rejected'), icon: PiXCircle, count: counts.rejected, dot: 'bg-red-500' },
  ];

  return (
    <div className="h-full max-w-[1600px] mx-auto w-full flex flex-col gap-2.5 overflow-hidden">
      {/* ── Row 1: Single-Line Compact Header + Filter Tabs + Search ── */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        <div className="flex items-center gap-2.5 flex-wrap">
          <h1 className="font-heading text-lg sm:text-xl font-extrabold text-text-primary tracking-tight">
            {t('title')}
          </h1>
          {counts.pending > 0 && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-xs font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/25">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
              {counts.pending}{' '}
              {locale === 'vi' ? 'chờ duyệt' : 'pending review'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Segmented Filter Tabs */}
          <div className="flex items-center bg-surface-card p-1 rounded-xl border border-surface-border gap-0.5 flex-wrap shadow-2xs">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = filterStatus === tab.key;
              return (
                <button
                  key={tab.key}
                  onClick={() => setFilterStatus(tab.key)}
                  className={clsx(
                    'flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap',
                    isActive
                      ? 'bg-amber-500 text-white shadow-2xs'
                      : 'text-text-muted hover:text-text-primary'
                  )}
                >
                  <Icon size={14} />
                  <span>{tab.label}</span>
                  <span
                    className={clsx(
                      'px-1.5 py-0.2 rounded text-[10px] font-extrabold',
                      isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-surface-bg text-text-secondary'
                    )}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search Input */}
          <div className="flex items-center bg-surface-card rounded-xl px-3 py-1.5 border border-surface-border focus-within:border-amber-400 shadow-2xs h-8">
            <PiMagnifyingGlass className="text-text-muted mr-1.5 shrink-0" size={14} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                locale === 'vi'
                  ? 'Tìm sinh viên, MSSV, môn học...'
                  : 'Search student, ID, course...'
              }
              className="bg-transparent border-none outline-none text-xs text-text-primary w-44 sm:w-52 placeholder:text-text-muted"
            />
          </div>
        </div>
      </div>

      {/* ── Row 2: Master-Detail Split Workspace (Internal Scroll Only) ── */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-3 overflow-hidden">
        {/* Left: Disputes Table */}
        <div className="flex-1 min-w-0 flex flex-col min-h-0">
          {isLoading ? (
            <div className="flex-1 flex items-center justify-center bg-surface-card rounded-2xl border border-surface-border">
              <div className="animate-spin w-8 h-8 border-4 border-amber-500 border-t-transparent rounded-full" />
            </div>
          ) : (
            <DisputesTable
              disputes={filteredDisputes}
              selectedDisputeId={selectedDisputeId}
              onViewDispute={(d) => setSelectedDisputeId(d.id)}
            />
          )}
        </div>

        {/* Right: Inline Dispute Inspector Card */}
        {selectedDispute && (
          <div className="w-full lg:w-[420px] xl:w-[450px] shrink-0 h-full flex flex-col min-h-0">
            <DisputeDetailPanel
              dispute={selectedDispute}
              onClose={() => setSelectedDisputeId(null)}
              onApprove={handleApprove}
              onReject={handleReject}
              isSubmitting={resolveMutation.isPending}
            />
          </div>
        )}
      </div>
    </div>
  );
}
