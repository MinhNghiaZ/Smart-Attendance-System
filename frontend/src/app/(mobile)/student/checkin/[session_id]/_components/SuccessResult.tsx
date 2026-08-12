'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { PiCheckCircle, PiClock, PiClockCounterClockwise } from 'react-icons/pi';
import { motion } from 'framer-motion';
import { useTranslations, useLocale } from 'next-intl';
import { PiBookOpen } from 'react-icons/pi';

interface SuccessResultProps {
  subjectName?: string;
}

export default function SuccessResult({ subjectName }: SuccessResultProps) {
  const language = useLocale();
  const tStudent = useTranslations('Student');
  const tCommon = useTranslations('Common');
  const timestamp = useMemo(() => {
    const now = new Date();
    const locale = language === 'vi' ? 'vi-VN' : 'en-US';
    const time = now.toLocaleTimeString(locale, {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
    const date = now.toLocaleDateString(locale, {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
    return { time, date };
  }, [language]);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.5, ease: 'easeOut' }}
      className="px-5 py-8 flex flex-col items-center"
    >
      {/* Animated checkmark */}
      <div className="relative mb-6">
        {/* Outer glow rings */}
        <motion.div
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.1, duration: 0.6 }}
          className="absolute -inset-8 rounded-full bg-emerald-100/60"
        />
        <motion.div
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.2, duration: 0.5 }}
          className="absolute -inset-4 rounded-full bg-emerald-100"
        />

        {/* Pulse animation */}
        <motion.div
          animate={{
            scale: [1, 1.15, 1],
            opacity: [0.3, 0, 0.3],
          }}
          transition={{
            duration: 2,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
          className="absolute -inset-8 rounded-full bg-emerald-300/30"
        />

        {/* Main icon */}
        <motion.div
          initial={{ scale: 0, rotate: -180 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{
            delay: 0.3,
            type: 'spring',
            stiffness: 200,
            damping: 15,
          }}
          className="relative w-24 h-24 rounded-full bg-gradient-to-br from-emerald-400 to-emerald-600 flex items-center justify-center shadow-xl shadow-emerald-200"
        >
          <PiCheckCircle size={48} className="text-white" />
        </motion.div>
      </div>

      {/* Success text */}
      <motion.h2
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.5 }}
        className="text-2xl font-bold text-emerald-600 mb-2 text-center"
      >
        {tStudent("SuccessResult.checkinSuccess")}
      </motion.h2>

      <motion.p
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.6 }}
        className="text-sm text-gray-500 mb-6 text-center"
      >
        {tStudent("SuccessResult.checkinSuccessDesc")}
      </motion.p>

      {/* Success info card */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.7 }}
        className="w-full rounded-2xl overflow-hidden mb-8 shadow-sm"
        style={{
          background: 'linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%)',
        }}
      >
        <div className="p-5">
          {subjectName && (
            <>
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/20 flex items-center justify-center shrink-0">
                  <PiBookOpen size={20} className="text-emerald-600" />
                </div>
                <div>
                  <p className="text-xs text-emerald-600/70 font-medium">
                    {tStudent('SuccessResult.subject')}
                  </p>
                  <p className="text-[15px] font-bold text-emerald-800 leading-tight">
                    {subjectName}
                  </p>
                </div>
              </div>
              <div className="h-px bg-emerald-300/30 my-3" />
            </>
          )}

          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 flex items-center justify-center shrink-0">
              <PiClock size={20} className="text-emerald-600" />
            </div>
            <div>
              <p className="text-xs text-emerald-600/70 font-medium">
                {tStudent("SuccessResult.checkinTime")}
              </p>
              <p className="text-lg font-bold text-emerald-800">
                {timestamp.time}
              </p>
            </div>
          </div>

          <div className="h-px bg-emerald-300/30 my-3" />

          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="text-xs text-emerald-600/70 font-medium">{tStudent("SuccessResult.checkinDate")}</p>
              <p className="text-sm font-semibold text-emerald-800">
                {timestamp.date}
              </p>
            </div>
            <div>
              <p className="text-xs text-emerald-600/70 font-medium">
                {tStudent("SuccessResult.checkinStatus")}
              </p>
              <p className="text-sm font-semibold text-emerald-700 flex items-center gap-1">
                <PiCheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                {tStudent("SuccessResult.status_present")}
              </p>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Celebration particles */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        {[
          { startX: -100, endX: -150, color: 'bg-emerald-400' },
          { startX: 80, endX: 120, color: 'bg-blue-400' },
          { startX: -40, endX: -60, color: 'bg-yellow-400' },
          { startX: 120, endX: 150, color: 'bg-pink-400' },
          { startX: -80, endX: -110, color: 'bg-purple-400' },
          { startX: 50, endX: 70, color: 'bg-emerald-300' },
        ].map((particle, i) => (
          <motion.div
            key={i}
            initial={{
              opacity: 0,
              y: 200,
              x: particle.startX,
            }}
            animate={{
              opacity: [0, 1, 0],
              y: -100,
              x: particle.endX,
            }}
            transition={{
              delay: 0.5 + i * 0.15,
              duration: 1.8,
              ease: 'easeOut',
            }}
            className={`absolute left-1/2 top-1/2 w-2 h-2 rounded-full ${particle.color}`}
          />
        ))}
      </div>

      {/* Action button */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.9 }}
        className="w-full"
      >
        <Link
          href="/student/history"
          className="flex items-center justify-center gap-2 w-full h-[52px] rounded-2xl border-2 border-blue-500 text-blue-600 font-bold text-[15px] transition-all duration-300 hover:bg-blue-50 active:scale-[0.98]"
        >
          <PiClockCounterClockwise size={18} />
          {tStudent("SuccessResult.backToHistory")}
        </Link>
      </motion.div>
    </motion.div>
  );
}
