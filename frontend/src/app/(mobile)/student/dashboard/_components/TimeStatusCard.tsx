'use client';

import { useState, useEffect } from 'react';
import { PiScanSmiley, PiBookOpen } from 'react-icons/pi';
import { motion } from 'framer-motion';
import { getDayLabel, formatDate } from '../_utils';
import { useTranslations, useLocale } from 'next-intl';
import type { TodaySession } from '../_types';
import type { PermissionStatusType } from './LocationPermissionCard';
import Link from 'next/link';

interface SessionStatus {
  session: TodaySession;
  type: 'in-progress' | 'upcoming';
  minutesUntil: number;
}

function getSessionStatus(sessions: TodaySession[], now: Date): SessionStatus | null {
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  // Chỉ hiển thị nút điểm danh cho session:
  // 1. Chưa có kết quả (pending), HOẶC
  // 2. Vắng (absent) nhưng KHÔNG bị giảng viên chốt thủ công
  const actionRequiredSessions = sessions.filter(
    (s) =>
      s.attendanceStatus === 'pending' ||
      (s.attendanceStatus === 'absent' && !s.isLockedByManual),
  );
  if (actionRequiredSessions.length === 0) return null;


  // First: find a session currently in its open window
  const inProgress = actionRequiredSessions.find((s) => {
    const earlyBuffer = s.timeWindows?.earlyBufferMinutes ?? 10;
    const [sh, sm] = s.startTime.split(':').map(Number);
    const [eh, em] = s.endTime.split(':').map(Number);
    const startMinutes = sh * 60 + sm;
    const endMinutes   = eh * 60 + em;
    // Gate: open from earlyBuffer min before start until end of class
    return currentMinutes >= startMinutes - earlyBuffer && currentMinutes <= endMinutes;
  });

  if (inProgress) {
    return { session: inProgress, type: 'in-progress', minutesUntil: 0 };
  }

  // Fallback: next upcoming session that needs action
  const upcoming = actionRequiredSessions
    .map((s) => {
      const [sh, sm] = s.startTime.split(':').map(Number);
      return { session: s, minutesUntil: sh * 60 + sm - currentMinutes };
    })
    .filter((s) => s.minutesUntil > 0)
    .sort((a, b) => a.minutesUntil - b.minutesUntil);

  if (upcoming.length > 0) {
    return { session: upcoming[0].session, type: 'upcoming', minutesUntil: upcoming[0].minutesUntil };
  }

  return null;
}

interface TimeStatusCardProps {
  sessions: TodaySession[];
  locationPermission?: PermissionStatusType;
  onRequireLocationPermission?: (sessionId: string) => void;
}

export default function TimeStatusCard({
  sessions,
  locationPermission = 'unknown',
  onRequireLocationPermission,
}: TimeStatusCardProps) {
  const [now, setNow] = useState<Date>(new Date());
  const [mounted, setMounted] = useState(false);
  const language = useLocale();
  const tCommon = useTranslations('Common');
  const tStudent = useTranslations('Student');

  useEffect(() => {
    setMounted(true);
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  if (!mounted) {
    return (
      <div className="relative z-10 -mt-12 mx-5 h-[130px] rounded-2xl bg-surface-card border border-surface-border p-5 shadow-xl opacity-50" />
    );
  }

  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const seconds = String(now.getSeconds()).padStart(2, '0');

  const activeStatus = getSessionStatus(sessions, now);
  
  // isCheckedIn will only show true if they have successfully checked in to at least one class today
  // AND there is no current active class waiting for them to check in right now.
  const hasSuccessfulCheckin = sessions.some(s => ['present', 'late', 'excused'].includes(s.attendanceStatus));
  const needsCheckinNow = activeStatus?.type === 'in-progress';
  const isCheckedIn = sessions.length > 0 && hasSuccessfulCheckin && !needsCheckinNow;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.5, delay: 0.15, ease: 'easeOut' }}
      className="relative z-10 -mt-12 mx-5"
    >
      <div className="rounded-2xl bg-surface-card border border-surface-border p-5 shadow-sm transition-colors duration-200">
        <div className="flex items-center justify-between">
          {/* Left side */}
          <div className="flex flex-col gap-1">
            <p className="text-[13px] font-medium text-text-muted">
              {getDayLabel(now, language as 'vi' | 'en')}, {formatDate(now)}
            </p>
            <div className="flex items-baseline gap-0.5">
              <span className="font-heading text-[40px] font-bold leading-none tracking-tight text-text-primary">
                {hours}:{minutes}
              </span>
              <span className="font-heading text-lg font-semibold text-text-muted">
                :{seconds}
              </span>
            </div>
            
            <div className="mt-1.5 flex flex-col gap-1.5">
              {/* Check-in status indicator */}
              <div className="flex items-center gap-1.5">
                <span
                  className={`inline-block h-2 w-2 rounded-full ${
                    isCheckedIn ? 'bg-emerald-500' : 'bg-red-500'
                  }`}
                />
                <span
                  className={`text-[13px] font-semibold ${
                    isCheckedIn ? 'text-emerald-600' : 'text-red-500'
                  }`}
                >
                  {isCheckedIn ? tCommon('checkedIn') : tCommon('notCheckedIn')}
                </span>
              </div>

              {/* Next session info */}
              <div className="flex items-start gap-1.5 text-[12.5px]">
                <PiBookOpen className="h-4 w-4 text-blue-500 shrink-0 mt-0.5" />
                {activeStatus ? (
                  activeStatus.type === 'in-progress' ? (
                    <span className="text-text-secondary">
                      {tStudent("ongoing")}: <strong className="text-blue-500 font-bold">{activeStatus.session.subjectName}</strong>
                    </span>
                  ) : (
                    <span className="text-text-secondary">
                      {tStudent("next")}: <strong className="text-text-primary font-bold">{activeStatus.session.subjectName}</strong> {tStudent("inTime")} <span className="text-blue-500 font-bold">{activeStatus.minutesUntil}{tStudent("minutesShort")}</span>
                    </span>
                  )
                ) : (
                  <span className="text-text-muted font-medium">{tStudent("noMoreClasses")}</span>
                )}
              </div>
            </div>
          </div>

          {/* Right side: Check-in button for active session */}
          {activeStatus ? (() => {
            const [sh, sm] = activeStatus.session.startTime.split(':').map(Number);
            const startMinutes = sh * 60 + sm;
            const currentMinutes = now.getHours() * 60 + now.getMinutes();
            const earlyBuffer = activeStatus.session.timeWindows?.earlyBufferMinutes ?? 10;
            const gracePeriod = activeStatus.session.timeWindows?.gracePeriodMinutes ?? 15;
            const maxLate = activeStatus.session.timeWindows?.maxLateMinutes ?? 30;

            const diff = currentMinutes - startMinutes;
            // diff > maxLate → gate closed (CHECKIN_EXPIRED)
            const isExpired = activeStatus.type === 'in-progress' && diff > maxLate;
            // gracePeriod < diff ≤ maxLate → late window
            const isLateWindow =
              activeStatus.type === 'in-progress' &&
              diff > gracePeriod &&
              diff <= maxLate;

            if (isExpired) {
              return (
                <div className="flex flex-col items-center gap-1.5 shrink-0 ml-3">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 border border-slate-200 shrink-0">
                    <PiScanSmiley className="h-7 w-7 text-slate-400" />
                  </div>
                  <span className="text-[10px] font-semibold text-slate-400 leading-tight text-center max-w-[64px] truncate">
                    {tStudent('expiredCheckin')}
                  </span>
                </div>
              );
            }

            const requiresGps = activeStatus.session.validations?.gpsEnabled !== false;
            const isGpsGranted = !requiresGps || locationPermission === 'granted';

            return (
              <Link
                href={`/student/checkin/${activeStatus.session.sessionId}`}
                onClick={(e) => {
                  if (!isGpsGranted) {
                    e.preventDefault();
                    onRequireLocationPermission?.(activeStatus.session.sessionId);
                  }
                }}
                className="group flex flex-col items-center gap-1.5 shrink-0 ml-3"
              >
                <motion.div
                  whileHover={{ scale: 1.08 }}
                  whileTap={{ scale: 0.95 }}
                  className="flex h-14 w-14 items-center justify-center rounded-2xl transition-all duration-200"
                  style={isLateWindow ? {
                    background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
                    boxShadow: '0 4px 14px rgba(217, 119, 6, 0.35)',
                  } : {
                    background: 'linear-gradient(135deg, #3b82f6 0%, #1e40af 100%)',
                    boxShadow: '0 4px 14px rgba(37, 99, 235, 0.35)',
                  }}
                >
                  <PiScanSmiley className="h-7 w-7 text-white" />
                </motion.div>
                <span className={`text-[10px] font-semibold leading-tight text-center max-w-[64px] truncate ${
                  isLateWindow ? 'text-amber-600' : 'text-blue-600'
                }`}>
                  {isLateWindow ? tStudent('lateCheckin') : tCommon('checkin')}
                </span>
              </Link>
            );
          })() : (
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-input border border-surface-border shrink-0 ml-3">
              <PiScanSmiley className="h-7 w-7 text-text-muted" />
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}

