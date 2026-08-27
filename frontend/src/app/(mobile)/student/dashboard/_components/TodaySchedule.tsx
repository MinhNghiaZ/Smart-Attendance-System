'use client';

import { PiBookOpen, PiClock, PiDoor } from 'react-icons/pi';
import { motion } from 'framer-motion';
import type { TodaySession } from '../_types';
import { getStatusConfig } from '../_utils';
import { useTranslations } from 'next-intl';

interface TodayScheduleProps {
  sessions: TodaySession[];
}

const listVariants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.1, delayChildren: 0.5 },
  },
};

const cardVariants: any = {
  hidden: { opacity: 0, x: -12 },
  show: {
    opacity: 1,
    x: 0,
    transition: { duration: 0.4, ease: 'easeOut' },
  },
};

export default function TodaySchedule({ sessions }: TodayScheduleProps) {
  const t = useTranslations('Common');

  return (
    <div className="px-5 mt-6 pb-8">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-[15px] font-bold text-text-primary">
          {t('todaySchedule')}
        </h3>
        <span className="text-[12px] font-semibold text-blue-600">
          {sessions.length} {t('sessionsCount')}
        </span>
      </div>

      <motion.div
        className="flex flex-col gap-3"
        variants={listVariants}
        initial="hidden"
        animate="show"
      >
        {sessions.map((session) => {
          const config = getStatusConfig(session.attendanceStatus);

          return (
            <motion.div
              key={session.sessionId}
              variants={cardVariants}
              className="rounded-2xl bg-surface-card border border-surface-border p-4 shadow-sm transition-all duration-200 hover:shadow-md"
            >
              {/* Subject name + code */}
              <div className="flex items-center gap-2 mb-1.5">
                <PiBookOpen className="h-4 w-4 text-blue-500 shrink-0" />
                <h4 className="text-[14px] font-bold text-text-primary truncate">
                  {session.subjectName}
                </h4>
              </div>

              {/* Time + Room row */}
              <div className="flex items-center gap-4 text-[12px] text-text-muted">
                <span className="flex items-center gap-1">
                  <PiClock className="h-3.5 w-3.5" />
                  {session.startTime} – {session.endTime}
                </span>
                <span className="flex items-center gap-1">
                  <PiDoor className="h-3.5 w-3.5" />
                  {session.roomName}
                </span>
              </div>

              {/* Status badge */}
              <div className="mt-2">
                {session.isLockedByManual && session.attendanceStatus === 'absent' ? (
                  /* Badge đặc biệt khi giảng viên chốt thủ công */
                  <span
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                    style={{ backgroundColor: '#fef3c7', color: '#92400e' }}
                  >
                    <span className="inline-block h-1.5 w-1.5 rounded-full bg-amber-600" />
                    {t('status_locked_manual')}
                  </span>
                ) : (
                  <span
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                    style={{
                      backgroundColor: config.bgColor,
                      color: config.color,
                    }}
                  >
                    <span
                      className="inline-block h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: config.color }}
                    />
                    {t(`status_${session.attendanceStatus}` as any)}
                  </span>
                )}

              </div>
            </motion.div>
          );
        })}

      </motion.div>
    </div>
  );
}

