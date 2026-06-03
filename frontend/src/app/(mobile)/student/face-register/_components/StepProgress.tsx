'use client';

import { motion } from 'framer-motion';
import { PiCheck } from 'react-icons/pi';
import { REGISTER_STEPS } from '../_utils';

interface StepProgressProps {
  capturedSteps: number[];
}

/** Thanh tiến trình 3 bước (thẳng → trái → phải) với animation */
export default function StepProgress({ capturedSteps }: StepProgressProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.2 }}
      className="flex items-center justify-center gap-3 mb-6"
    >
      {REGISTER_STEPS.map((step, index) => {
        const isDone = capturedSteps.includes(step.id);
        const isActive = index === capturedSteps.length;

        return (
          <div key={step.id} className="flex items-center gap-3">
            <div className="flex flex-col items-center gap-1.5">
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-full border-2 transition-all duration-300 ${
                  isDone
                    ? 'bg-gradient-to-br from-[#22c55e] to-[#16a34a] border-green-400 text-white shadow-md shadow-green-200/50'
                    : isActive
                      ? 'bg-gradient-to-br from-[#3b82f6] to-[#2563eb] border-blue-400 text-white shadow-md shadow-blue-200/50'
                      : 'bg-gray-100 border-gray-200 text-gray-400'
                }`}
              >
                {isDone ? (
                  <PiCheck className="h-5 w-5" />
                ) : (
                  <span className="text-sm font-bold">{step.id}</span>
                )}
              </div>
              <span
                className={`text-[10px] font-semibold ${
                  isDone
                    ? 'text-green-600'
                    : isActive
                      ? 'text-blue-600'
                      : 'text-gray-400'
                }`}
              >
                {step.label}
              </span>
            </div>
            {index < REGISTER_STEPS.length - 1 && (
              <div
                className={`h-[2px] w-8 rounded-full mb-5 transition-colors duration-300 ${
                  capturedSteps.length > index
                    ? 'bg-green-400'
                    : 'bg-gray-200'
                }`}
              />
            )}
          </div>
        );
      })}
    </motion.div>
  );
}
