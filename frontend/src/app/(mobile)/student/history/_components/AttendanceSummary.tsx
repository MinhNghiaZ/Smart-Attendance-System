'use client';

import { motion } from 'framer-motion';
import { PiCalendarBlank, PiCheckCircle, PiClock, PiXCircle } from 'react-icons/pi';
import type { AttendanceSummaryStats } from '../_types';
import { useTranslations, useLocale } from 'next-intl';

interface AttendanceSummaryProps {
  stats: AttendanceSummaryStats;
}

const summaryCards = [
  {
    key: 'total',
    label: 'Tổng cộng',
    icon: PiCalendarBlank,
    gradient: 'from-[#3b82f6] to-[#2563eb]',
    shadow: 'shadow-blue-200/60',
  },
  {
    key: 'present',
    label: 'Có mặt',
    icon: PiCheckCircle,
    gradient: 'from-[#22c55e] to-[#16a34a]',
    shadow: 'shadow-green-200/60',
  },
  {
    key: 'late',
    label: 'Đi trễ',
    icon: PiClock,
    gradient: 'from-[#f59e0b] to-[#d97706]',
    shadow: 'shadow-amber-200/60',
  },
  {
    key: 'absent',
    label: 'Vắng mặt',
    icon: PiXCircle,
    gradient: 'from-[#ef4444] to-[#dc2626]',
    shadow: 'shadow-red-200/60',
  },
] as const;

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.08,
    },
  },
};

const cardVariants: any = {
  hidden: { opacity: 0, y: 20, scale: 0.95 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.4, ease: 'easeOut' },
  },
};

export default function AttendanceSummary({ stats }: AttendanceSummaryProps) {
  const language = useLocale();
  const tCommon = useTranslations('Common');
  const tStudent = useTranslations('Student');

  const getCardLabel = (key: string) => {
    switch (key) {
      case 'total': return tStudent('AttendanceSummary.total');
      case 'present': return tCommon('status_present');
      case 'late': return tCommon('status_late');
      case 'absent': return tCommon('status_absent');
      default: return '';
    }
  };

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className="grid grid-cols-4 gap-2 px-4 -mt-8 relative z-10"
    >
      {summaryCards.map((card) => {
        const Icon = card.icon;
        const value = stats[card.key as keyof AttendanceSummaryStats];

        return (
          <motion.div
            key={card.key}
            variants={cardVariants}
            className={`flex flex-col items-center justify-center rounded-2xl bg-gradient-to-br ${card.gradient} p-3 shadow-lg ${card.shadow}`}
          >
            <Icon className="h-5 w-5 text-white/80 mb-1" />
            <span className="text-xl font-bold text-white leading-none">
              {value}
            </span>
            <span className="text-[10px] text-white/80 mt-1 font-medium text-center leading-tight">
              {getCardLabel(card.key)}
            </span>
          </motion.div>
        );
      })}
    </motion.div>
  );
}
