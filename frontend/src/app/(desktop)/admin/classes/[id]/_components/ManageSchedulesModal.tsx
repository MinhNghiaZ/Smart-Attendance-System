'use client';

import { useState } from 'react';
import { PiX, PiCalendar, PiClock, PiDoor, PiTrash, PiArrowsClockwise, PiPlus } from 'react-icons/pi';
import { useDeleteSectionSchedule, useGenerateSessions } from '@/lib/api/hooks/classes';
import ConfirmModal from '@/app/(desktop)/admin/_components/ConfirmModal';
import { useTranslations, useLocale } from 'next-intl';
import toast from 'react-hot-toast';

interface ScheduleItem {
  scheduleId: string;
  roomId: string;
  roomCode: string;
  dayOfWeek: string;
  startTime: string | Date;
  endTime: string | Date;
  startDate: string | Date;
  endDate: string | Date;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  sectionId: string;
  schedules: ScheduleItem[];
  onOpenAddSchedule: () => void;
}

export function formatTime(time: string | Date | undefined): string {
  if (!time) return '--:--';
  if (typeof time === 'string') {
    if (time.includes('T')) {
      const d = new Date(time);
      if (!isNaN(d.getTime())) {
        return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' });
      }
    }
    return time.substring(0, 5);
  }
  if (time instanceof Date) {
    return time.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' });
  }
  return String(time);
}

export function formatDate(date: string | Date | undefined, locale = 'vi'): string {
  if (!date) return '';
  const d = new Date(date);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString(locale === 'vi' ? 'vi-VN' : 'en-US');
}

export default function ManageSchedulesModal({
  isOpen,
  onClose,
  sectionId,
  schedules,
  onOpenAddSchedule,
}: Props) {
  const t = useTranslations('Admin.ManageSchedulesModal');
  const tClass = useTranslations('Admin.ClassDetails');
  const locale = useLocale();

  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [generatingId, setGeneratingId] = useState<string | null>(null);

  const deleteMutation = useDeleteSectionSchedule();
  const generateMutation = useGenerateSessions();

  if (!isOpen) return null;

  const handleDelete = async () => {
    if (!deleteId) return;
    try {
      await deleteMutation.mutateAsync({ scheduleId: deleteId, sectionId });
      toast.success(t('deleteSuccess'));
      setDeleteId(null);
    } catch (err: any) {
      toast.error(
        err.response?.data?.error?.message ||
        err.response?.data?.message ||
        err.message ||
        t('deleteConfirmTitle')
      );
    }
  };

  const handleGenerate = async (scheduleId: string) => {
    setGeneratingId(scheduleId);
    try {
      await generateMutation.mutateAsync({ scheduleId, sectionId });
      toast.success(t('generateSuccess'));
    } catch (err: any) {
      toast.error(
        err.response?.data?.error?.message ||
        err.response?.data?.message ||
        err.message ||
        'Error generating sessions'
      );
    } finally {
      setGeneratingId(null);
    }
  };

  return (
    <>
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[90] animate-fade-in" onClick={onClose} />
      
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 pointer-events-none">
        <div className="bg-surface-card w-full max-w-[680px] rounded-3xl shadow-2xl border border-surface-border pointer-events-auto animate-zoom-in flex flex-col overflow-hidden max-h-[90vh]">
          
          {/* Modal Header */}
          <div className="px-6 py-5 flex items-center justify-between border-b border-surface-border shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-accent/10 flex items-center justify-center">
                <PiCalendar size={20} className="text-accent" />
              </div>
              <div>
                <h2 className="font-heading text-xl font-bold text-text-primary">
                  {t('title')} ({schedules.length})
                </h2>
                <p className="text-xs text-text-muted mt-0.5">
                  {t('subtitle')}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  onClose();
                  onOpenAddSchedule();
                }}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-accent text-white text-xs font-semibold hover:bg-accent-hover trans-all shadow-sm"
              >
                <PiPlus size={16} />
                <span>{t('addSchedule')}</span>
              </button>
              <button onClick={onClose} className="p-2 rounded-xl text-text-muted hover:text-text-primary hover:bg-surface-input trans-all">
                <PiX size={20} />
              </button>
            </div>
          </div>

          {/* Modal Body */}
          <div className="p-6 overflow-y-auto custom-scrollbar flex-1 space-y-4">
            {schedules.length === 0 ? (
              <div className="py-12 text-center flex flex-col items-center justify-center">
                <div className="w-14 h-14 rounded-2xl bg-surface-input flex items-center justify-center text-text-muted mb-3 border border-surface-border">
                  <PiCalendar size={28} />
                </div>
                <p className="text-base font-semibold text-text-primary">{t('noSchedules')}</p>
                <p className="text-xs text-text-muted mt-1 max-w-sm">
                  {t('noSchedulesDesc')}
                </p>
                <button
                  onClick={() => {
                    onClose();
                    onOpenAddSchedule();
                  }}
                  className="mt-4 flex items-center gap-2 px-4 py-2 rounded-xl bg-accent text-white text-sm font-semibold hover:bg-accent-hover trans-all shadow-md"
                >
                  <PiPlus size={18} />
                  <span>{t('addFirstSchedule')}</span>
                </button>
              </div>
            ) : (
              schedules.map((sch, idx) => {
                const dayLabel = tClass(`day_${sch.dayOfWeek}` as any) || sch.dayOfWeek;
                const timeStr = `${formatTime(sch.startTime)} – ${formatTime(sch.endTime)}`;
                const isGenerating = generatingId === sch.scheduleId;

                return (
                  <div
                    key={sch.scheduleId || idx}
                    className="p-4 rounded-2xl bg-surface-input/70 border border-surface-border hover:border-accent/40 trans-all flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5 flex-1">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <span className="px-3 py-1 rounded-xl text-xs font-bold bg-accent/15 text-accent border border-accent/20">
                          {dayLabel}
                        </span>
                        <div className="flex items-center gap-1.5 text-sm font-bold text-text-primary font-mono">
                          <PiClock size={16} className="text-accent" />
                          <span>{timeStr}</span>
                        </div>
                        <div className="flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-medium bg-surface-card border border-surface-border text-text-secondary">
                          <PiDoor size={14} className="text-emerald-500" />
                          <span>{t('room')}: <strong className="text-text-primary">{sch.roomCode}</strong></span>
                        </div>
                      </div>

                      <p className="text-xs text-text-muted flex items-center gap-1.5 pt-1">
                        <span>{t('effectiveFrom')} <strong>{formatDate(sch.startDate, locale)}</strong> {t('to')} <strong>{formatDate(sch.endDate, locale)}</strong></span>
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      <button
                        onClick={() => handleGenerate(sch.scheduleId)}
                        disabled={isGenerating}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-text-secondary bg-surface-card hover:text-accent border border-surface-border hover:border-accent/40 trans-all disabled:opacity-50"
                        title={t('generateSessions')}
                      >
                        <PiArrowsClockwise className={isGenerating ? 'animate-spin text-accent' : ''} size={15} />
                        <span>{isGenerating ? t('generating') : t('generateSessions')}</span>
                      </button>
                      <button
                        onClick={() => setDeleteId(sch.scheduleId)}
                        className="p-2 rounded-xl text-text-muted hover:text-red-500 hover:bg-red-500/10 border border-surface-border hover:border-red-500/20 trans-all"
                        title={t('deleteSchedule')}
                      >
                        <PiTrash size={16} />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Modal Footer */}
          <div className="px-6 py-4 bg-surface-input flex justify-end border-t border-surface-border shrink-0">
            <button
              onClick={onClose}
              className="px-5 py-2 rounded-xl text-sm font-semibold text-text-secondary hover:text-text-primary hover:bg-surface-card border border-transparent hover:border-surface-border trans-all"
            >
              {t('close')}
            </button>
          </div>
          
        </div>
      </div>

      <ConfirmModal
        isOpen={deleteId !== null}
        title={t('deleteConfirmTitle')}
        message={t('deleteConfirmMsg')}
        type="delete"
        onConfirm={handleDelete}
        onCancel={() => setDeleteId(null)}
      />
    </>
  );
}
