'use client';

import { motion } from 'framer-motion';
import { PiCheckCircleFill, PiArrowRight } from 'react-icons/pi';

interface SuccessModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  buttonText?: string;
  onConfirm: () => void;
}

export default function SuccessModal({
  isOpen,
  title,
  message,
  buttonText = 'Xem danh sách lớp',
  onConfirm,
}: SuccessModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onConfirm}
      />

      {/* Modal Dialog */}
      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.9, y: 16 }}
        transition={{ type: 'spring', damping: 25, stiffness: 350 }}
        className="relative z-10 w-full max-w-sm bg-surface-card border border-surface-border rounded-3xl p-6 shadow-2xl flex flex-col items-center text-center gap-4"
      >
        {/* Icon */}
        <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center shadow-inner">
          <PiCheckCircleFill size={36} />
        </div>

        {/* Text */}
        <div className="space-y-1.5">
          <h3 className="font-heading text-xl font-bold text-text-primary">
            {title}
          </h3>
          <p className="text-xs text-text-muted leading-relaxed">
            {message}
          </p>
        </div>

        {/* Confirm Button */}
        <button
          type="button"
          onClick={onConfirm}
          className="w-full mt-2 py-3 px-5 rounded-xl bg-accent hover:bg-accent-hover text-white font-bold text-sm shadow-lg shadow-accent/25 hover:shadow-accent/40 active:scale-95 trans-all flex items-center justify-center gap-2"
        >
          <span>{buttonText}</span>
          <PiArrowRight size={16} />
        </button>
      </motion.div>
    </div>
  );
}
