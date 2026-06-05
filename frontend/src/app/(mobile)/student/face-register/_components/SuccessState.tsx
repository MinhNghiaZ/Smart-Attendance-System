'use client';

import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { PiConfetti, PiShieldCheck } from 'react-icons/pi';
import { useLanguage } from '@/context/LanguageContext';

interface SuccessStateProps {
  onReset: () => void;
}

/** Màn hình thành công sau khi hoàn tất đăng ký khuôn mặt 3 bước */
export default function SuccessState({ onReset }: SuccessStateProps) {
  const router = useRouter();
  const { t } = useLanguage();

  return (
    <motion.div
      key="success"
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.5, ease: 'easeOut' }}
      className="flex-1 flex flex-col items-center justify-center text-center px-4"
    >
      <motion.div
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ delay: 0.2, type: 'spring', stiffness: 200 }}
        className="flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-[#22c55e] to-[#16a34a] shadow-xl shadow-green-200/50 mb-6"
      >
        <PiShieldCheck className="h-12 w-12 text-white" />
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4 }}
      >
        <div className="flex items-center justify-center gap-2 mb-2">
          <PiConfetti className="h-5 w-5 text-amber-500" />
          <h2 className="text-xl font-bold text-gray-900">
            {t("completed")}
          </h2>
          <PiConfetti className="h-5 w-5 text-amber-500" />
        </div>
        <p className="text-base font-semibold text-green-600 mb-2">
          {t("faceRegisterSuccess")}
        </p>
        <p className="text-sm text-gray-400 max-w-[280px] mx-auto">
          {t("faceRegisterSuccessDesc")}
        </p>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.6 }}
        className="w-full mt-8 space-y-3"
      >
        <button
          onClick={() => router.push('/student/dashboard')}
          className="w-full rounded-2xl bg-gradient-to-r from-[#2563eb] to-[#1d4ed8] py-4 text-base font-bold text-white shadow-lg shadow-blue-300/40 transition-all hover:shadow-xl active:scale-[0.97]"
        >
          {t("backToHome")}
        </button>
        <button
          onClick={onReset}
          className="w-full rounded-2xl bg-gray-100 py-3.5 text-sm font-semibold text-gray-600 transition-all hover:bg-gray-200 active:scale-[0.97]"
        >
          {t("registerAgain")}
        </button>
      </motion.div>
    </motion.div>
  );
}
