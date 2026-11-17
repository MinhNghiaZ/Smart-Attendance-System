'use client';

import { useState, useEffect } from 'react';
import { AnimatePresence } from 'framer-motion';
import dynamic from 'next/dynamic';
import MobileHeader from '@/components/layout/student/MobileHeader';
import { PiSpinner } from 'react-icons/pi';
import SubmittingStep from './_components/SubmittingStep';
import CheckinResult from './_components/CheckinResult';
import LocationGuideModal from '@/components/LocationGuideModal';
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
  const tStudent = useTranslations('Student');
  const [isDismissed, setIsDismissed] = useState(false);
  const [manualShowGpsGuide, setManualShowGpsGuide] = useState(false);

  const {
    submissionError,
    currentStep,
    checkinResult,
    isProcessing,
    faceAttempts,
    isReRegistrationMode,
    isGpsPermissionDenied,
    handleFaceCapture,
    handleRetry,
    handleStartReRegistration,
    startSilentGps,
  } = useCheckin();

  // Bắt đầu thu thập GPS ngầm ngay khi trang load
  useEffect(() => {
    startSilentGps();
  }, [startSilentGps]);

  // Tự động mở modal khi bị khóa quyền (code === 1), trừ khi người dùng đã chủ động đóng
  const showGpsGuide = manualShowGpsGuide || (isGpsPermissionDenied && !isDismissed);

  const onRetryWithReset = () => {
    setIsDismissed(false);
    setManualShowGpsGuide(false);
    handleRetry();
  };

  const onStartReRegWithReset = () => {
    setIsDismissed(false);
    setManualShowGpsGuide(false);
    handleStartReRegistration();
  };

  return (
    <div className="min-h-dvh bg-[#f0f6ff] flex flex-col pb-6">
      {/* Sticky Mobile Header */}
      <MobileHeader title={t('checkin')} showBack={currentStep === 'face'} />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col justify-start">
        <div className="w-full max-w-md mx-auto">
          <AnimatePresence mode="wait">
            {currentStep === 'face' && (
              <div key="face-step-wrapper" className="space-y-3">
                {isReRegistrationMode && (
                  <div className="mx-4 p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs">
                    <p className="font-bold flex items-center gap-1.5">
                      {tStudent('CheckinResult.reRegisterBannerTitle')}
                    </p>
                    <p className="mt-0.5 text-amber-700">
                      {tStudent('CheckinResult.reRegisterBannerDesc')}
                    </p>
                  </div>
                )}
                {showGpsGuide ? (
                  <div className="mx-4 h-[360px] rounded-2xl bg-white border border-blue-100 flex flex-col items-center justify-center p-6 text-center shadow-sm">
                    <div className="w-14 h-14 rounded-full bg-blue-50 flex items-center justify-center mb-3">
                      <PiSpinner className="animate-spin text-2xl text-blue-600" />
                    </div>
                    <p className="text-sm font-semibold text-gray-800">
                      {tStudent('waitingGpsPermission')}
                    </p>
                    <p className="text-xs text-gray-500 mt-1 max-w-[260px]">
                      {tStudent('waitingGpsPermissionDesc')}
                    </p>
                  </div>
                ) : (
                  <FaceVerifyStep
                    key="face-step"
                    onVerify={handleFaceCapture}
                    onReset={onRetryWithReset}
                    submissionError={submissionError}
                    isProcessing={isProcessing}
                  />
                )}
              </div>
            )}

            {currentStep === 'submitting' && (
              <SubmittingStep key="submitting-step" />
            )}

            {currentStep === 'result' && checkinResult && (
              <CheckinResult
                key="result-step"
                result={checkinResult}
                onRetry={onRetryWithReset}
                onStartReRegistration={onStartReRegWithReset}
                faceAttempts={faceAttempts}
                onOpenGpsGuide={() => {
                  setIsDismissed(false);
                  setManualShowGpsGuide(true);
                }}
              />
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Modal hướng dẫn bật GPS chính xác */}
      <LocationGuideModal
        isOpen={showGpsGuide}
        onClose={() => {
          setIsDismissed(true);
          setManualShowGpsGuide(false);
          startSilentGps({ force: true });
        }}
      />
    </div>
  );
}
