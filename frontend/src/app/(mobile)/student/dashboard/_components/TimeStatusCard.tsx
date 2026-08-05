'use client';

import { useState, useEffect } from 'react';
import { PiScanSmiley, PiBookOpen } from 'react-icons/pi';
import { motion } from 'framer-motion';
import { getDayLabel, formatDate, MOCK_TODAY_SESSIONS } from '../_utils';
import { useTranslations, useLocale } from 'next-intl';
import type { TodaySession } from '../_types';
import Link from 'next/link';

interface SessionStatus {
  session: TodaySession;
  type: 'in-progress' | 'upcoming';
  minutesUntil: number;
}

function getSessionStatus(sessions: TodaySession[], now: Date): SessionStatus | null {
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  const pendingSessions = sessions.filter((s) => s.status === 'pending');
  if (pendingSessions.length === 0) return null;

  // First: find a session currently in progress
  const inProgress = pendingSessions.find((s) => {
    const [sh, sm] = s.start_time.split(':').map(Number);
    const [eh, em] = s.end_time.split(':').map(Number);
    return currentMinutes >= sh * 60 + sm && currentMinutes <= eh * 60 + em;
  });

  if (inProgress) {
    return { session: inProgress, type: 'in-progress', minutesUntil: 0 };
  }

  // Fallback: next upcoming pending session
  const upcoming = pendingSessions
    .map((s) => {
      const [sh, sm] = s.start_time.split(':').map(Number);
      return { session: s, minutesUntil: sh * 60 + sm - currentMinutes };
    })
    .filter((s) => s.minutesUntil > 0)
    .sort((a, b) => a.minutesUntil - b.minutesUntil);

  if (upcoming.length > 0) {
    return { session: upcoming[0].session, type: 'upcoming', minutesUntil: upcoming[0].minutesUntil };
  }

  return null;
}

export default function TimeStatusCard() {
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

  const activeStatus = getSessionStatus(MOCK_TODAY_SESSIONS, now);
  const isCheckedIn = false;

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
                      {tStudent("ongoing")}: <strong className="text-blue-500 font-bold">{activeStatus.session.subject_name}</strong>
                    </span>
                  ) : (
                    <span className="text-text-secondary">
                      {tStudent("next")}: <strong className="text-text-primary font-bold">{activeStatus.session.subject_name}</strong> {tStudent("inTime")} <span className="text-blue-500 font-bold">{activeStatus.minutesUntil}{tStudent("minutesShort")}</span>
                    </span>
                  )
                ) : (
                  <span className="text-text-muted font-medium">{tStudent("noMoreClasses")}</span>
                )}
              </div>
            </div>
          </div>

          {/* Right side: Check-in button for active session */}
          {activeStatus ? (
            <Link
              href={`/student/checkin/${activeStatus.session.session_id}`}
              className="group flex flex-col items-center gap-1.5 shrink-0 ml-3"
            >
              <motion.div
                whileHover={{ scale: 1.08 }}
                whileTap={{ scale: 0.95 }}
                className="flex h-14 w-14 items-center justify-center rounded-2xl transition-all duration-200"
                style={{
                  background:
                    'linear-gradient(135deg, #3b82f6 0%, #1e40af 100%)',
                  boxShadow: '0 4px 14px rgba(37, 99, 235, 0.35)',
                }}
              >
                <PiScanSmiley className="h-7 w-7 text-white" />
              </motion.div>
              <span className="text-[10px] font-semibold text-blue-600 leading-tight text-center max-w-[64px] truncate">
                {tCommon('checkin')}
              </span>
            </Link>
          ) : (
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-input border border-surface-border shrink-0 ml-3">
              <PiScanSmiley className="h-7 w-7 text-text-muted" />
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
