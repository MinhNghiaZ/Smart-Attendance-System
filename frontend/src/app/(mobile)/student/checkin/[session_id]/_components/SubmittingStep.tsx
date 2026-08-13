'use client';

import { motion } from 'framer-motion';
import { PiSpinnerGap, PiShieldCheck, PiWifiHigh, PiScanSmiley } from 'react-icons/pi';
import { useTranslations } from 'next-intl';

export default function SubmittingStep() {
  const t = useTranslations('Student');

  const checks = [
    { icon: PiScanSmiley,  label: t('Submitting.checkFace') },
    { icon: PiWifiHigh,    label: t('Submitting.checkNetwork') },
    { icon: PiShieldCheck, label: t('Submitting.checkGps') },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.35, ease: 'easeOut' }}
      className="px-5 py-10 flex flex-col items-center justify-center min-h-[60vh]"
    >
      {/* Spinner chính */}
      <div className="relative mb-8">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 1.5, repeat: Infinity, ease: 'linear' }}
          className="w-24 h-24"
        >
          <PiSpinnerGap size={96} className="text-blue-500" />
        </motion.div>
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-12 h-12 rounded-full bg-blue-600 flex items-center justify-center shadow-lg shadow-blue-300">
            <PiShieldCheck size={24} className="text-white" />
          </div>
        </div>
      </div>

      {/* Tiêu đề */}
      <motion.h2
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="text-[18px] font-bold text-gray-900 mb-2 text-center"
      >
        {t('Submitting.title')}
      </motion.h2>
      <motion.p
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
        className="text-sm text-gray-500 mb-10 text-center max-w-[260px] leading-relaxed"
      >
        {t('Submitting.subtitle')}
      </motion.p>

      {/* Các bước đang kiểm tra */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4 }}
        className="w-full space-y-3"
      >
        {checks.map(({ icon: Icon, label }, i) => (
          <motion.div
            key={label}
            initial={{ opacity: 0, x: -16 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.4 + i * 0.15 }}
            className="flex items-center gap-3 bg-blue-50 border border-blue-100 rounded-2xl px-4 py-3"
          >
            <div className="w-8 h-8 rounded-xl bg-blue-100 flex items-center justify-center shrink-0">
              <Icon size={16} className="text-blue-600" />
            </div>
            <span className="text-[13px] font-semibold text-blue-700">{label}</span>
            <motion.div
              animate={{ opacity: [1, 0.3, 1] }}
              transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.4 }}
              className="ml-auto w-2 h-2 rounded-full bg-blue-500"
            />
          </motion.div>
        ))}
      </motion.div>
    </motion.div>
  );
}
