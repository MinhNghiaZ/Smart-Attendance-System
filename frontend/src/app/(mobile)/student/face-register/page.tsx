'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { PiCaretLeft, PiWarning } from 'react-icons/pi';
import { useRouter } from 'next/navigation';
import { useFaceRegister } from './_hooks';
import CameraFrame from './_components/CameraFrame';
import SuccessState from './_components/SuccessState';
import { useLanguage } from '@/context/LanguageContext';
import MobileHeader from '@/components/layout/student/MobileHeader';

export default function FaceRegisterPage() {
  const router = useRouter();
  const { t } = useLanguage();
  const {
    capturedSteps,
    capturedPreviews,
    isCapturing,
    isComplete,
    activeStep,
    error,
    handleCapture,
    handleReset,
  } = useFaceRegister();

  return (
    <div className="min-h-screen bg-[#f0f6ff] flex flex-col">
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
