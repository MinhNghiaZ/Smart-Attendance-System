'use client';

import { useState, useRef, useEffect } from 'react';
import clsx from 'clsx';
import type { ClassSession } from '../_types';
import { useLocale, useTranslations } from 'next-intl';
import { PiCaretLeft, PiCaretRight, PiCaretDown, PiCalendar, PiCheckCircle, PiWarningCircle, PiXCircle, PiClock } from 'react-icons/pi';

interface Props {
  sessions: ClassSession[];
  selectedSessionId: string | null;
  onSelectSession: (sessionId: string) => void;
}

export default function SessionsList({ sessions, selectedSessionId, onSelectSession }: Props) {
  const t = useTranslations('Admin.SessionsList');
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const locale = useLocale();

  const currentIndex = sessions.findIndex((s) => s.sessionId === selectedSessionId);
  const currentSession = sessions[currentIndex >= 0 ? currentIndex : 0];

  // Close dropdown when clicking outside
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

  if (!currentSession || sessions.length === 0) return null;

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

  const totalStudents = currentSession.totalStudents || 0;
  const attendancePercent =
    totalStudents > 0 ? Math.round((currentSession.presentCount / totalStudents) * 100) : 0;

  const percentColor =
    attendancePercent >= 80
      ? 'text-emerald-600'
      : attendancePercent >= 50
      ? 'text-amber-500'
      : 'text-red-500';

  // Today in Vietnam (UTC+7)
  const now = new Date();
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
  const vnMs = utcMs + 7 * 3600000;
  const todayStr = new Date(vnMs).toISOString().slice(0, 10);

  return (
    <div className="relative inline-flex items-center" ref={dropdownRef}>
      <div className="bg-surface-card rounded-2xl border border-surface-border shadow-xs flex items-center p-1 gap-1">
        {/* Previous Session Button */}
        <button
          onClick={handlePrev}
          disabled={currentIndex <= 0}
          className="p-2 rounded-xl text-text-muted hover:text-accent hover:bg-surface-input disabled:opacity-30 disabled:hover:bg-transparent trans-all cursor-pointer disabled:cursor-not-allowed"
          title={t('prevSession')}
        >
          <PiCaretLeft size={16} />
        </button>

        {/* Dropdown Trigger */}
        <button
          onClick={() => setIsOpen(!isOpen)}
          className={clsx(
            "flex items-center gap-2.5 px-3 py-1.5 rounded-xl hover:bg-surface-input/80 trans-all cursor-pointer border",
            isOpen ? "bg-surface-input border-accent/40" : "border-transparent"
          )}
        >
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-md text-[11px] font-extrabold bg-accent/15 text-accent border border-accent/20">
              {t('sessionCount', { current: currentIndex + 1, total: sessions.length })}
            </span>
            <div className="flex items-center gap-1.5 font-bold text-sm text-text-primary">
              <PiCalendar size={15} className="text-text-muted" />
              <span>{currentSession.date}</span>
              <span className="text-xs font-normal text-text-muted">({currentSession.dayOfWeek})</span>
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-1.5 text-xs font-bold pl-2 border-l border-surface-border">
            <span className="text-emerald-600 flex items-center gap-0.5">
              <PiCheckCircle size={13} /> {currentSession.presentCount}
            </span>
            <span className="text-amber-500 flex items-center gap-0.5">
              <PiWarningCircle size={13} /> {currentSession.lateCount}
            </span>
            <span className="text-red-500 flex items-center gap-0.5">
              <PiXCircle size={13} /> {currentSession.absentCount}
            </span>
            <span className={clsx("font-extrabold ml-1", percentColor)}>{attendancePercent}%</span>
          </div>

          <PiCaretDown size={14} className={clsx("text-text-muted transition-transform duration-200", isOpen && "rotate-180")} />
        </button>

        {/* Next Session Button */}
        <button
          onClick={handleNext}
          disabled={currentIndex >= sessions.length - 1}
          className="p-2 rounded-xl text-text-muted hover:text-accent hover:bg-surface-input disabled:opacity-30 disabled:hover:bg-transparent trans-all cursor-pointer disabled:cursor-not-allowed"
          title={t('nextSession')}
        >
          <PiCaretRight size={16} />
        </button>
      </div>

      {/* Popover Dropdown of all Sessions */}
      {isOpen && (
        <div className="absolute top-full left-0 mt-2 z-50 w-80 sm:w-96 bg-surface-card rounded-2xl border border-surface-border shadow-2xl overflow-hidden animate-zoom-in">
          <div className="p-3 bg-surface-input/60 border-b border-surface-border flex items-center justify-between">
            <span className="text-xs font-bold text-text-primary uppercase tracking-wider">
              {t('sessionsListTitle')} ({sessions.length})
            </span>
            <span className="text-[11px] text-text-muted">
              {t('selectDateDesc')}
            </span>
          </div>

          <div className="max-h-72 overflow-y-auto custom-scrollbar p-1.5 space-y-1">
            {sessions.map((s, idx) => {
              const isSelected = s.sessionId === currentSession.sessionId;
              const isToday = s.date === todayStr;
              const sPercent =
                s.totalStudents > 0 ? Math.round((s.presentCount / s.totalStudents) * 100) : 0;

              return (
                <button
                  key={s.sessionId || idx}
                  onClick={() => {
                    onSelectSession(s.sessionId);
                    setIsOpen(false);
                  }}
                  className={clsx(
                    "w-full flex items-center justify-between p-2.5 rounded-xl text-left trans-all cursor-pointer border",
                    isSelected
                      ? "bg-accent/15 border-accent/40 text-text-primary font-bold shadow-xs"
                      : "bg-surface-card hover:bg-surface-input border-transparent hover:border-surface-border text-text-secondary"
                  )}
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={clsx(
                        "w-6 h-6 rounded-lg flex items-center justify-center text-xs font-extrabold shrink-0",
                        isSelected ? "bg-accent text-white" : "bg-surface-input text-text-muted"
                      )}
                    >
                      {idx + 1}
                    </span>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-text-primary font-mono">{s.date}</span>
                        <span className="text-[11px] text-text-muted">({s.dayOfWeek})</span>
                        {isToday && (
                          <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-emerald-500 text-white uppercase tracking-tight">
                            {t('todayBadge')}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 text-[11px] text-text-muted mt-0.5 font-mono">
                        <PiClock size={12} />
                        <span>{s.startTime?.toString().slice(0, 5)} – {s.endTime?.toString().slice(0, 5)}</span>
                        {s.room && <span className="text-text-secondary">• {s.room}</span>}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 text-right shrink-0">
                    <span className="text-xs font-extrabold text-emerald-600">{s.presentCount}✓</span>
                    <span className="text-xs font-extrabold text-red-500">{s.absentCount}✗</span>
                    <span className="text-xs font-black text-text-primary ml-1">{sPercent}%</span>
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
