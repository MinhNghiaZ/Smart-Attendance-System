'use client';

import { AnimatePresence } from 'framer-motion';
import MobileHeader from '@/components/layout/student/MobileHeader';
import StepIndicator from './_components/StepIndicator';
import FaceVerifyStep from './_components/FaceVerifyStep';
import LocationVerifyStep from './_components/LocationVerifyStep';
import SuccessResult from './_components/SuccessResult';
import { useCheckin } from './_hooks';
import { useLanguage } from '@/context/LanguageContext';
import { MOCK_SESSION } from './_utils';

export default function CheckinPage() {
  const { t } = useLanguage();
  const {
    currentStep,
    faceResult,
    locationResult,
    isProcessing,
    handleFaceVerify,
    handleResetFaceVerify,
    handleLocationVerify,
  } = useCheckin();

  return (
    <div className="min-h-screen bg-[#f0f6ff] flex flex-col pb-6">
      {/* Sticky Mobile Header */}
      <MobileHeader title={t("checkin")} showBack={true} />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col justify-start">
        {/* Only show step indicator for face/location steps, hide on success page */}
        {currentStep !== 'success' && <StepIndicator currentStep={currentStep} />}

        <div className="w-full max-w-md mx-auto">
          <AnimatePresence mode="wait">
            {currentStep === 'face' && (
              <FaceVerifyStep
                key="face-step"
                onVerify={handleFaceVerify}
                onReset={handleResetFaceVerify}
                isProcessing={isProcessing}
                result={faceResult}
              />
            )}

            {currentStep === 'location' && (
              <LocationVerifyStep
                key="location-step"
                onVerify={handleLocationVerify}
                isProcessing={isProcessing}
                result={locationResult}
              />
            )}

            {currentStep === 'success' && (
              <SuccessResult key="success-step" subjectName={MOCK_SESSION.subject_name} />
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
