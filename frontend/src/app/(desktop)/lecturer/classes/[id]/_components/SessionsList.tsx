"use client";
import { useEffect, useRef } from 'react';
import clsx from 'clsx';
import { PiCalendarCheckDuotone, PiCheckCircleDuotone, PiClockDuotone } from 'react-icons/pi';
import type { ClassSessionItem } from '@/lib/api/hooks/classes';
import { useTranslations } from 'next-intl';

interface Props {
  sessions: ClassSessionItem[];
  selectedSessionId: string | null;
  onSelectSession: (id: string) => void;
}

export default function SessionsList({ sessions, selectedSessionId, onSelectSession }: Props) {
  const t = useTranslations('Lecturer.SessionsList');
  const tAdmin = useTranslations('Admin.SessionsList');
  const selectedRef = useRef<HTMLButtonElement | null>(null);

  const vnMs = Date.now() + 7 * 60 * 60 * 1000;
  const todayStr = new Date(vnMs).toISOString().slice(0, 10);

  useEffect(() => {
    if (selectedRef.current) {
      selectedRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [selectedSessionId, sessions]);

  return (
    <div className="bg-surface-card rounded-2xl border-2 border-surface-border shadow-sm p-4 flex flex-col h-[300px] shrink-0 animate-fade-in-up stagger-1">
      <h2 className="font-heading text-lg font-extrabold text-text-primary mb-3 flex items-center justify-between px-1 shrink-0">
        <span className="flex items-center gap-2">
          <PiCalendarCheckDuotone className="text-amber-500" size={22} />
          {t('title')}
        </span>
        <span className="text-xs font-bold text-text-muted bg-surface-input px-2 py-0.5 rounded-md">
          {sessions.length}
        </span>
      </h2>
      <div className="flex flex-col gap-2 overflow-y-auto custom-scrollbar flex-1 min-h-0 pr-1 pb-1">
        {sessions.map((session, idx) => {
          const isSelected = selectedSessionId === session.sessionId;
          const isToday = session.date === todayStr;

          return (
            <button
              key={session.sessionId}
              ref={isSelected ? selectedRef : null}
              onClick={() => onSelectSession(session.sessionId)}
              className={clsx(
                "w-full flex items-center justify-between p-3 rounded-xl border-2 trans-all text-left cursor-pointer shrink-0",
                isSelected
                  ? "bg-amber-50 dark:bg-amber-500/10 border-amber-500 shadow-sm"
                  : "bg-surface-input border-transparent hover:border-surface-border hover:bg-surface-card-hover"
              )}
            >
              <div>
                <div className="flex items-center gap-2">
                  <p className={clsx(
                    "font-bold text-sm",
                    isSelected ? "text-amber-700 dark:text-amber-500" : "text-text-primary"
                  )}>
                    {t('session')} {idx + 1}
                  </p>
                  {isToday && (
                    <span className="px-1.5 py-0.2 rounded text-[10px] font-extrabold bg-emerald-500 text-white uppercase tracking-tight shadow-xs">
                      {tAdmin('todayBadge')}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-xs font-medium text-text-muted font-mono">
                    {session.date}
                  </span>
                  <span className="w-1 h-1 rounded-full bg-surface-border"></span>
                  <span className="text-xs font-semibold text-text-secondary font-mono">
                    {session.startTime}
                  </span>
                </div>
              </div>

              <div className="flex flex-col items-end gap-1.5">
                <span className={clsx(
                  "text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider",
                  session.sessionStatus === 'completed' ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400" :
                  session.sessionStatus === 'ongoing' ? "bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-400 animate-pulse" :
                  session.sessionStatus === 'cancelled' ? "bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-400" :
                  "bg-surface-border text-text-secondary"
                )}>
                  {session.sessionStatus === 'completed' ? t('completed') : session.sessionStatus === 'ongoing' ? t('ongoing') : session.sessionStatus === 'cancelled' ? 'Cancelled' : t('scheduled')}
                </span>
                
                {session.summary && (
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold text-emerald-600 flex items-center gap-0.5">
                      <PiCheckCircleDuotone /> {session.summary.presentCount}
                    </span>
                    <span className="text-[11px] font-bold text-amber-600 flex items-center gap-0.5">
                      <PiClockDuotone /> {session.summary.lateCount}
                    </span>
                  </div>
                )}
              </div>
            </button>
          );
        })}
        {sessions.length === 0 && (
          <p className="text-sm text-text-muted text-center py-4">{t('noSessionsFound')}</p>
        )}
      </div>
    </div>
  );
}

