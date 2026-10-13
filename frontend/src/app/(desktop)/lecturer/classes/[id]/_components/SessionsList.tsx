"use client";
import { useState, useRef, useEffect } from 'react';
import clsx from 'clsx';
import {
  PiCaretLeft,
  PiCaretRight,
  PiCaretDown,
  PiCalendarCheckDuotone,
  PiCheckCircleDuotone,
  PiClockDuotone,
  PiXCircleDuotone,
  PiMapPinDuotone,
} from 'react-icons/pi';
import type { ClassSessionItem } from '@/lib/api/hooks/classes';
import { useTranslations, useLocale } from 'next-intl';

interface Props {
  sessions: ClassSessionItem[];
  selectedSessionId: string | null;
  onSelectSession: (id: string) => void;
}

const DAY_LABELS_VI: Record<string, string> = {
  Monday: 'Thứ Hai',
  Tuesday: 'Thứ Ba',
  Wednesday: 'Thứ Tư',
  Thursday: 'Thứ Năm',
  Friday: 'Thứ Sáu',
  Saturday: 'Thứ Bảy',
  Sunday: 'Chủ Nhật',
};

function formatTimeShort(val?: string) {
  if (!val) return '--:--';
  if (val.includes('T')) return val.slice(11, 16);
  return val.slice(0, 5);
}

export default function SessionsList({ sessions, selectedSessionId, onSelectSession }: Props) {
  const t = useTranslations('Lecturer.SessionsList');
  const tAdmin = useTranslations('Admin.SessionsList');
  const locale = useLocale();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const currentIndex = sessions.findIndex((s) => s.sessionId === selectedSessionId);
  const currentSession = sessions[currentIndex >= 0 ? currentIndex : 0];

  const vnMs = Date.now() + 7 * 60 * 60 * 1000;
  const todayStr = new Date(vnMs).toISOString().slice(0, 10);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  if (!currentSession || sessions.length === 0) {
    return (
      <div className="bg-surface-card rounded-2xl border border-surface-border px-4 py-2.5 text-xs font-semibold text-text-muted">
        {t('noSessionsFound')}
      </div>
    );
  }

  const handlePrev = () => {
    if (currentIndex > 0) {
      onSelectSession(sessions[currentIndex - 1].sessionId);
    }
  };

  const handleNext = () => {
    if (currentIndex < sessions.length - 1) {
      onSelectSession(sessions[currentIndex + 1].sessionId);
    }
  };

  const DAY_SHORT_VI: Record<string, string> = {
    Monday: 'T2',
    Tuesday: 'T3',
    Wednesday: 'T4',
    Thursday: 'T5',
    Friday: 'T6',
    Saturday: 'T7',
    Sunday: 'CN',
  };

  const getDayLabel = (dow: string) =>
    locale === 'vi' ? DAY_LABELS_VI[dow] || dow : dow;

  const getDayShort = (dow: string) =>
    locale === 'vi' ? DAY_SHORT_VI[dow] || dow : dow.slice(0, 3);

  const getStatusBadge = (status: string) => {
    if (status === 'completed') {
      return {
        label: t('completed'),
        cls: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/25',
      };
    }
    if (status === 'ongoing') {
      return {
        label: t('ongoing'),
        cls: 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/25 animate-pulse',
      };
    }
    if (status === 'cancelled') {
      return {
        label: locale === 'vi' ? 'Đã hủy' : 'Cancelled',
        cls: 'bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/25',
      };
    }
    return {
      label: t('scheduled'),
      cls: 'bg-surface-input text-text-secondary border-surface-border',
    };
  };

  const activeBadge = getStatusBadge(currentSession.sessionStatus);
  const isCurrentToday = currentSession.date === todayStr;

  return (
    <div className="relative inline-flex items-center shrink-0" ref={dropdownRef}>
      <div className="bg-surface-card rounded-xl border border-surface-border shadow-2xs flex items-center p-0.5 gap-0.5 h-9">
        {/* Previous Session Button */}
        <button
          onClick={handlePrev}
          disabled={currentIndex <= 0}
          className="p-1.5 rounded-lg text-text-muted hover:text-amber-600 hover:bg-surface-input disabled:opacity-30 disabled:hover:bg-transparent trans-all cursor-pointer disabled:cursor-not-allowed"
          title={tAdmin('prevSession')}
        >
          <PiCaretLeft size={14} />
        </button>

        {/* Dropdown Trigger */}
        <button
          onClick={() => setIsOpen(!isOpen)}
          className={clsx(
            'flex items-center gap-2 px-2.5 py-1 rounded-lg hover:bg-surface-input/80 trans-all cursor-pointer border',
            isOpen ? 'bg-surface-input border-amber-500/40' : 'border-transparent'
          )}
        >
          <div className="flex items-center gap-1.5">
            <span className="px-1.5 py-0.5 rounded text-[11px] font-extrabold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/25 whitespace-nowrap leading-none">
              {t('session')} {currentIndex + 1}/{sessions.length}
            </span>
            <div className="flex items-center gap-1 font-bold text-xs sm:text-[13px] text-text-primary whitespace-nowrap">
              <PiCalendarCheckDuotone size={15} className="text-amber-500 shrink-0" />
              <span className="font-mono">{currentSession.date}</span>
              <span className="text-[11px] font-semibold text-text-muted">
                ({getDayShort(currentSession.dayOfWeek)})
              </span>
            </div>
            {isCurrentToday && (
              <span className="px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-emerald-500 text-white uppercase tracking-tight leading-none">
                {tAdmin('todayBadge')}
              </span>
            )}
          </div>

          <div className="hidden sm:flex items-center pl-1.5 border-l border-surface-border">
            <span
              className={clsx(
                'text-[10px] font-bold px-2 py-0.5 rounded-full border uppercase tracking-wider whitespace-nowrap leading-none',
                activeBadge.cls
              )}
            >
              {activeBadge.label}
            </span>
          </div>

          <PiCaretDown
            size={13}
            className={clsx(
              'text-text-muted transition-transform duration-200',
              isOpen && 'rotate-180'
            )}
          />
        </button>

        {/* Next Session Button */}
        <button
          onClick={handleNext}
          disabled={currentIndex >= sessions.length - 1}
          className="p-1.5 rounded-lg text-text-muted hover:text-amber-600 hover:bg-surface-input disabled:opacity-30 disabled:hover:bg-transparent trans-all cursor-pointer disabled:cursor-not-allowed"
          title={tAdmin('nextSession')}
        >
          <PiCaretRight size={14} />
        </button>
      </div>

      {/* Popover Dropdown of all Sessions */}
      {isOpen && (
        <div className="absolute top-full left-0 mt-2 z-50 w-80 sm:w-[400px] bg-surface-card rounded-2xl border border-surface-border shadow-2xl overflow-hidden animate-zoom-in">
          <div className="p-3 bg-surface-input/60 border-b border-surface-border flex items-center justify-between">
            <span className="text-xs font-bold text-text-primary uppercase tracking-wider">
              {t('title')} ({sessions.length})
            </span>
            <span className="text-[11px] text-text-muted">
              {tAdmin('selectDateDesc')}
            </span>
          </div>

          <div className="max-h-72 overflow-y-auto custom-scrollbar p-1.5 space-y-1">
            {sessions.map((s, idx) => {
              const isSelected = s.sessionId === currentSession.sessionId;
              const isToday = s.date === todayStr;
              const badge = getStatusBadge(s.sessionStatus);

              return (
                <button
                  key={s.sessionId || idx}
                  onClick={() => {
                    onSelectSession(s.sessionId);
                    setIsOpen(false);
                  }}
                  className={clsx(
                    'w-full flex items-center justify-between p-2.5 rounded-xl text-left trans-all cursor-pointer border',
                    isSelected
                      ? 'bg-amber-500/10 border-amber-500/40 text-text-primary font-bold shadow-xs'
                      : 'bg-surface-card hover:bg-surface-input border-transparent hover:border-surface-border text-text-secondary'
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={clsx(
                        'w-6 h-6 rounded-lg flex items-center justify-center text-xs font-extrabold shrink-0',
                        isSelected
                          ? 'bg-amber-500 text-white'
                          : 'bg-surface-input text-text-muted'
                      )}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-text-primary font-mono">
                          {s.date}
                        </span>
                        <span className="text-[11px] text-text-muted">
                          ({getDayLabel(s.dayOfWeek)})
                        </span>
                        {isToday && (
                          <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-emerald-500 text-white uppercase tracking-tight">
                            {tAdmin('todayBadge')}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-text-muted mt-0.5 font-mono">
                        <span>
                          {formatTimeShort(s.startTime)} – {formatTimeShort(s.endTime)}
                        </span>
                        {s.room && (
                          <span className="text-text-secondary inline-flex items-center gap-0.5 font-sans font-semibold">
                            • <PiMapPinDuotone size={11} className="text-amber-500" /> {s.room}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1 shrink-0 ml-2">
                    <span
                      className={clsx(
                        'text-[9px] font-bold px-1.5 py-0.5 rounded-full border uppercase tracking-wider',
                        badge.cls
                      )}
                    >
                      {badge.label}
                    </span>
                    {s.summary && (
                      <div className="flex items-center gap-1.5 text-[11px] font-bold">
                        <span className="text-emerald-600 flex items-center gap-0.5">
                          <PiCheckCircleDuotone size={12} /> {s.summary.presentCount}
                        </span>
                        <span className="text-amber-500 flex items-center gap-0.5">
                          <PiClockDuotone size={12} /> {s.summary.lateCount}
                        </span>
                        <span className="text-red-500 flex items-center gap-0.5">
                          <PiXCircleDuotone size={12} /> {s.summary.absentCount}
                        </span>
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
