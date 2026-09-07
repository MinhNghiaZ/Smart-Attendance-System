'use client';

import { useEffect } from 'react';
import { AnimatePresence } from 'framer-motion';
import dynamic from 'next/dynamic';
import MobileHeader from '@/components/layout/student/MobileHeader';
import { PiSpinner } from 'react-icons/pi';
import SubmittingStep from './_components/SubmittingStep';
import CheckinResult from './_components/CheckinResult';
import { useCheckin } from './_hooks';
import { useTranslations } from 'next-intl';

const FaceVerifyStep = dynamic(() => import('./_components/FaceVerifyStep'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[360px] w-full items-center justify-center rounded-2xl bg-black/5">
      <PiSpinner className="animate-spin text-3xl text-blue-600" />
    </div>
  ),
});

export default function CheckinPage() {
  const t = useTranslations('Common');
  const {
    currentStep,
    checkinResult,
    isProcessing,
    handleFaceCapture,
    handleRetry,
    startSilentGps,
  } = useCheckin();

  // Bắt đầu thu thập GPS ngầm ngay khi trang load
  useEffect(() => {
    startSilentGps();
  }, [startSilentGps]);

  return (
    <div className="min-h-dvh bg-[#f0f6ff] flex flex-col pb-6">
      {/* Sticky Mobile Header */}
      <MobileHeader title={t('checkin')} showBack={currentStep === 'face'} />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col justify-start">
        <div className="w-full max-w-md mx-auto">
          <AnimatePresence mode="wait">
            {currentStep === 'face' && (
              <FaceVerifyStep
                key="face-step"
                onVerify={handleFaceCapture}
                onReset={() => {}}
                isProcessing={isProcessing}
              />
            )}

            {currentStep === 'submitting' && (
              <SubmittingStep key="submitting-step" />
            )}

            {currentStep === 'result' && checkinResult && (
              <CheckinResult
                key="result-step"
                result={checkinResult}
                onRetry={handleRetry}
              />
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
