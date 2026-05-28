'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { LuChevronLeft } from 'react-icons/lu';
import { useRouter } from 'next/navigation';
import { useFaceRegister } from './_hooks';
import StepProgress from './_components/StepProgress';
import CameraFrame from './_components/CameraFrame';
import SuccessState from './_components/SuccessState';

export default function FaceRegisterPage() {
  const router = useRouter();
  const {
    capturedSteps,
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
      <header className="sticky top-0 z-40 bg-white shadow-sm">
        <div className="relative flex items-center justify-center h-14 px-4">
          <button
            onClick={() => router.back()}
            className="absolute left-3 flex items-center justify-center w-9 h-9 rounded-full hover:bg-gray-100 transition-colors duration-200"
            aria-label="Quay lại"
          >
            <LuChevronLeft className="text-xl text-gray-700" />
          </button>
          <h1 className="text-base font-semibold text-gray-900 truncate max-w-[260px]">
            Đăng ký khuôn mặt
          </h1>
        </div>
      </header>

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
                  Để sử dụng tính năng điểm danh, bạn cần đăng ký khuôn mặt
                  của mình.
                </p>
              </motion.div>

              {/* Error Display */}
              {error && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="mb-6 p-4 bg-red-50 border border-red-200 text-red-700 text-sm rounded-2xl text-center font-medium shadow-sm"
                >
                  {error}
                </motion.div>
              )}

              {/* Step Progress Indicator */}
              <StepProgress capturedSteps={capturedSteps} />

              {/* Camera Frame + Instruction + Capture Button */}
              <CameraFrame
                activeStep={activeStep}
                capturedCount={capturedSteps.length}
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
