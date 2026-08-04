"use client";
import clsx from 'clsx';
import type { ClassSession } from '../_types';
import { useLanguage } from '@/context/LanguageContext';

import { PiCaretLeft, PiCaretRight } from 'react-icons/pi';

interface Props {
  sessions: ClassSession[];
  selectedSessionId: string | null;
  onSelectSession: (sessionId: string) => void;
}

export default function SessionsList({ sessions, selectedSessionId, onSelectSession }: Props) {
  const { language } = useLanguage();

  const currentIndex = sessions.findIndex(s => s.sessionId === selectedSessionId);
  const currentSession = sessions[currentIndex] || sessions[0];
  
  if (!currentSession) return null;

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

  const attendancePercent = Math.round((currentSession.presentCount / currentSession.totalStudents) * 100);
  const percentColor = attendancePercent >= 90
    ? 'text-emerald-600'
    : attendancePercent >= 80
      ? 'text-amber-500'
      : 'text-red-500';

  return (
    <div className="bg-surface-card rounded-xl border border-surface-border trans-color flex items-center gap-1 px-1.5 py-1 min-w-max">
      <button 
        onClick={handlePrev} 
        disabled={currentIndex === 0}
        className="p-1.5 rounded-lg text-text-muted hover:text-accent hover:bg-accent/10 disabled:opacity-30 trans-all"
      >
        <PiCaretLeft size={16} />
      </button>

      <div className="flex items-center gap-2 px-2">
        <span className="text-[13px] font-bold text-text-primary whitespace-nowrap">{currentSession.date}</span>
        <span className="text-[11px] font-medium text-text-muted whitespace-nowrap">{currentSession.dayOfWeek}</span>
        <div className="flex items-center gap-1.5 text-[11px] font-semibold">
          <span className="text-emerald-600">✓{currentSession.presentCount}</span>
          <span className="text-amber-500">!{currentSession.lateCount}</span>
          <span className="text-red-500">✗{currentSession.absentCount}</span>
          <span className={clsx("font-extrabold", percentColor)}>{attendancePercent}%</span>
        </div>
      </div>

      <button 
        onClick={handleNext} 
        disabled={currentIndex === sessions.length - 1}
        className="p-1.5 rounded-lg text-text-muted hover:text-accent hover:bg-accent/10 disabled:opacity-30 trans-all"
      >
        <PiCaretRight size={16} />
      </button>
    </div>
  );
}
