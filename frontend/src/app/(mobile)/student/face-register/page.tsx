'use client';

import { motion, AnimatePresence } from 'framer-motion';
import dynamic from 'next/dynamic';
import { PiWarning, PiShieldCheck, PiSpinner } from 'react-icons/pi';
import { useRouter } from 'next/navigation';
import { useFaceRegister } from './_hooks';
import SuccessState from './_components/SuccessState';
import { useTranslations } from 'next-intl';
import MobileHeader from '@/components/layout/student/MobileHeader';

const CameraFrame = dynamic(() => import('./_components/CameraFrame'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[320px] w-full items-center justify-center rounded-2xl bg-black/5">
      <PiSpinner className="animate-spin text-3xl text-blue-600" />
    </div>
  ),
});

import { useCurrentUser } from '@/lib/api/hooks/auth';

export default function FaceRegisterPage() {
  const router = useRouter();
  const t = useTranslations('Student');
  const { data: user } = useCurrentUser();

  // Đảm bảo chỉ có role 'student' mới được truy cập trang đăng ký khuôn mặt
  if (user && user.role !== 'student') {
    if (typeof window !== 'undefined') {
      if (user.role === 'lecturer') router.replace('/lecturer/dashboard');
      else if (user.role === 'admin') router.replace('/admin/dashboard');
      else router.replace('/login');
    }
    return null;
  }
  const {
    capturedSteps,
    capturedPreviews,
    isCapturing,
    isComplete,
    activeStep,
    error,
    handleCapture,
    handleReset,
    handleRetry,
  } = useFaceRegister();

  if (user?.hasFaceRegistered) {
    return (
      <div className="min-h-dvh bg-[#f0f6ff] flex flex-col">
        <MobileHeader title={t("faceRegisterTitle")} showBack={true} />
        <div className="flex-1 px-5 py-6 flex flex-col items-center justify-center text-center">
          <div className="bg-green-100 p-6 rounded-full mb-6">
            <PiShieldCheck className="h-12 w-12 text-green-600" />
          </div>
          <h2 className="text-xl font-bold text-gray-900 mb-2">
            {t("faceAlreadyRegistered")}
          </h2>
          <p className="text-sm text-gray-500 mb-8 max-w-[280px]">
            {t("faceAlreadyRegisteredDesc")}
          </p>
          <button
            onClick={() => router.push('/student/dashboard')}
            className="w-full max-w-[280px] rounded-2xl bg-gradient-to-r from-[#2563eb] to-[#1d4ed8] py-4 text-base font-bold text-white shadow-lg shadow-blue-300/40 transition-all hover:shadow-xl active:scale-[0.97]"
          >
            {t("backToHome")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[#f0f6ff] flex flex-col">
      {/* Header */}
      <MobileHeader title={t("faceRegisterTitle")} showBack={true} />

      <div className="flex-1 px-5 py-6 flex flex-col">
        <AnimatePresence mode="wait">
          {!isComplete ? (
            <motion.div
              key="registration"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, x: -50 }}
              className="flex-1 flex flex-col"
            >
              {/* Explanation */}
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 }}
                className="text-center mb-6"
              >
                <p className="text-sm text-gray-500 leading-relaxed">
                  {t("faceRegisterDesc")}
                </p>
              </motion.div>

              {/* Error Display */}
              {error && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="mb-6 p-4 bg-red-50 border border-red-100 text-red-800 text-sm rounded-2xl flex items-start gap-3 shadow-sm font-medium"
                >
                  <PiWarning className="h-5 w-5 text-red-500 shrink-0 mt-0.5" />
                  <span className="flex-1 leading-relaxed text-left">{error}</span>
                </motion.div>
              )}

              {/* Camera Frame + Instruction + Capture Button */}
              <CameraFrame
                activeStep={activeStep}
                capturedCount={capturedSteps.length}
                capturedPreviews={capturedPreviews}
                isCapturing={isCapturing}
                error={error}
                onRetry={handleRetry}
                onCapture={handleCapture}
              />
            </motion.div>
          ) : (
            <SuccessState onReset={handleReset} />
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
