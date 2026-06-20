"use client";
import { PiCalendarBlank, PiClock, PiMapPin, PiCheckCircle, PiWarning, PiXCircle } from 'react-icons/pi';
import clsx from 'clsx';
import type { ClassSession } from '../_types';
import { useLanguage } from '@/context/LanguageContext';

interface Props {
  sessions: ClassSession[];
  selectedSessionId: string | null;
  onSelectSession: (sessionId: string) => void;
}

export default function SessionsList({ sessions, selectedSessionId, onSelectSession }: Props) {
  const { language } = useLanguage();

  return (
    <div className="bg-surface-card rounded-[20px] border border-surface-border trans-color overflow-hidden">
      <div className="p-5 border-b border-surface-border">
        <h3 className="font-heading text-lg font-bold text-text-primary">
          {language === 'vi' ? 'Danh sách buổi học' : 'Session List'}
        </h3>
        <p className="text-text-muted text-xs mt-0.5">
          {language === 'vi' ? 'Chọn buổi học để xem/chỉnh sửa điểm danh' : 'Select a session to view/edit attendance'}
        </p>
      </div>
      <div className="divide-y divide-surface-border/50">
        {sessions.map((session) => {
          const isSelected = session.sessionId === selectedSessionId;
          const attendancePercent = Math.round((session.presentCount / session.totalStudents) * 100);
          return (
            <button
              key={session.sessionId}
              onClick={() => onSelectSession(session.sessionId)}
              className={clsx(
                "w-full text-left px-5 py-4 trans-all hover:bg-surface-card-hover group",
                isSelected && "bg-teal-500/5 border-l-3 border-l-teal-500"
              )}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className={clsx(
                    "w-10 h-10 rounded-xl flex items-center justify-center text-white text-xs font-bold",
                    isSelected
                      ? "bg-gradient-to-br from-teal-500 to-teal-700"
                      : "bg-surface-input text-text-muted"
                  )}
                  style={isSelected ? {} : undefined}
                  >
                    <PiCalendarBlank size={18} className={isSelected ? "text-white" : "text-text-muted"} />
                  </div>
                  <div>
                    <p className={clsx("text-sm font-semibold", isSelected ? "text-teal-700" : "text-text-primary")}>
                      {session.date}
                    </p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="text-[11px] text-text-muted">{session.dayOfWeek}</span>
                      <span className="text-[11px] text-text-muted flex items-center gap-1">
                        <PiClock size={10} /> {session.startTime} - {session.endTime}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <div className="flex items-center gap-1 text-emerald-600">
                    <PiCheckCircle size={12} /> {session.presentCount}
                  </div>
                  <div className="flex items-center gap-1 text-amber-600">
                    <PiWarning size={12} /> {session.lateCount}
                  </div>
                  <div className="flex items-center gap-1 text-red-500">
                    <PiXCircle size={12} /> {session.absentCount}
                  </div>
                  <span className={clsx(
                    "ml-2 font-bold",
                    attendancePercent >= 90 ? "text-emerald-600" : attendancePercent >= 80 ? "text-amber-600" : "text-red-500"
                  )}>
                    {attendancePercent}%
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
