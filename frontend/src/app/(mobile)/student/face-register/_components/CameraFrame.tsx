'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { LuCamera } from 'react-icons/lu';
import type { FaceRegisterStep } from '../_types';

interface CameraFrameProps {
  activeStep: FaceRegisterStep;
  capturedCount: number;
  isCapturing: boolean;
  onCapture: () => void;
}

/** Khung camera vuông 1:1 với góc trang trí và hiệu ứng chụp ảnh */
export default function CameraFrame({
  activeStep,
  capturedCount,
  isCapturing,
  onCapture,
}: CameraFrameProps) {
  return (
    <>
      {/* Camera Frame */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.3, duration: 0.4 }}
        className="flex justify-center mb-5"
      >
        <div
          onClick={onCapture}
          className={`relative aspect-square w-full max-w-[280px] rounded-3xl border-2 border-dashed flex items-center justify-center cursor-pointer transition-all duration-300 overflow-hidden ${
            isCapturing
              ? 'border-blue-400 bg-blue-50/80'
              : 'border-blue-300 bg-gradient-to-br from-blue-50 to-white hover:border-blue-400 hover:shadow-lg'
          }`}
        >
          {/* Corner decorations */}
          <div className="absolute top-3 left-3 w-6 h-6 border-t-3 border-l-3 border-blue-400 rounded-tl-lg" />
          <div className="absolute top-3 right-3 w-6 h-6 border-t-3 border-r-3 border-blue-400 rounded-tr-lg" />
          <div className="absolute bottom-3 left-3 w-6 h-6 border-b-3 border-l-3 border-blue-400 rounded-bl-lg" />
          <div className="absolute bottom-3 right-3 w-6 h-6 border-b-3 border-r-3 border-blue-400 rounded-br-lg" />

          <AnimatePresence mode="wait">
            {isCapturing ? (
              <motion.div
                key="capturing"
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.8 }}
                className="flex flex-col items-center gap-3"
              >
                <div className="h-16 w-16 rounded-full border-4 border-blue-300 border-t-blue-600 animate-spin" />
                <span className="text-sm font-medium text-blue-600">
                  Đang chụp...
                </span>
              </motion.div>
            ) : (
              <motion.div
                key="idle"
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.8 }}
                className="flex flex-col items-center gap-3"
              >
                <div className="flex h-20 w-20 items-center justify-center rounded-full bg-blue-100">
                  <LuCamera className="h-10 w-10 text-blue-500" />
                </div>
                <span className="text-sm text-gray-400 font-medium">
                  Chạm để chụp ảnh
                </span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>

      {/* Step Instruction */}
      <motion.div
        key={activeStep.id}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-center mb-6"
      >
        <p className="text-sm font-semibold text-gray-700">
          {activeStep.instruction}
        </p>
        <p className="text-xs text-gray-400 mt-1.5">
          Tiến độ: {capturedCount}/3
        </p>
      </motion.div>

      {/* Capture Button */}
      <motion.button
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4 }}
        onClick={onCapture}
        disabled={isCapturing}
        className={`w-full rounded-2xl py-4 text-base font-bold text-white shadow-lg transition-all duration-300 active:scale-[0.97] ${
          isCapturing
            ? 'bg-gray-300 shadow-none cursor-not-allowed'
            : 'bg-gradient-to-r from-[#2563eb] to-[#1d4ed8] shadow-blue-300/40 hover:shadow-xl'
        }`}
      >
        {isCapturing ? 'Đang xử lý...' : 'Chụp ảnh'}
      </motion.button>
    </>
  );
}
