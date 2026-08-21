'use client';

import { useEffect } from 'react';
import { motion } from 'framer-motion';
import { PiWarningCircle, PiArrowClockwise, PiHouse } from 'react-icons/pi';
import { useTranslations } from 'next-intl';

export default function StudentError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations('Student.Error');

  useEffect(() => {
    console.error('Student zone error:', error);
  }, [error]);

  return (
    <div className="min-h-[80vh] flex flex-col items-center justify-center p-6 text-center">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.3 }}
        className="w-full max-w-sm"
      >
        {/* Warning Icon */}
        <div className="relative mx-auto mb-6 w-20 h-20">
          <div className="absolute inset-0 rounded-full bg-red-100 animate-pulse" />
          <div className="relative w-20 h-20 rounded-full bg-red-50 flex items-center justify-center border border-red-200">
            <PiWarningCircle className="w-10 h-10 text-red-500" />
          </div>
        </div>

        {/* Title */}
        <h2 className="text-xl font-bold text-text-primary mb-2">
          {t('title')}
        </h2>

        {/* Description */}
        <p className="text-text-secondary text-sm mb-6 px-4">
          {t('description')}
        </p>

        {/* Action Buttons */}
        <div className="space-y-2.5 px-4">
          <button
            onClick={() => reset()}
            className="flex items-center justify-center gap-2 w-full py-3 bg-gradient-to-r from-red-500 to-rose-600 text-white font-medium rounded-xl shadow-md shadow-red-500/10 hover:shadow-lg hover:shadow-red-500/20 active:scale-[0.98] transition-all duration-200 text-sm cursor-pointer"
          >
            <PiArrowClockwise className="w-4 h-4" />
            {t('retry')}
          </button>

          <a
            href="/student/dashboard"
            className="flex items-center justify-center gap-2 w-full py-3 bg-surface-card border border-surface-border text-text-secondary font-medium rounded-xl hover:bg-surface-card-hover active:scale-[0.98] transition-all duration-200 text-sm shadow-sm cursor-pointer"
          >
            <PiHouse className="w-4 h-4" />
            {t('backDashboard')}
          </a>
        </div>
      </motion.div>
    </div>
  );
}
