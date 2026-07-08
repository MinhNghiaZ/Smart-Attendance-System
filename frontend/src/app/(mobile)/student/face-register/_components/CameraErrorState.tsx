'use client';

import { motion } from 'framer-motion';
import { PiCameraSlash, PiLock, PiArrowCounterClockwise, PiWarning, PiXCircle } from 'react-icons/pi';
import { CameraErrorDetail } from '../../_utils/cameraErrors';
import { useLanguage } from '@/context/LanguageContext';

interface CameraErrorStateProps {
  error: CameraErrorDetail;
  onRetry: () => void;
}

export default function CameraErrorState({ error, onRetry }: CameraErrorStateProps) {
  const { t } = useLanguage();

  const getIcon = () => {
    switch (error.iconType) {
      case 'permission':
        return <PiLock className="h-10 w-10 text-red-500" />;
      case 'busy':
        return <PiWarning className="h-10 w-10 text-amber-500" />;
      case 'hardware':
        return <PiCameraSlash className="h-10 w-10 text-gray-400" />;
      case 'unknown':
      default:
        return <PiXCircle className="h-10 w-10 text-red-500" />;
    }
  };

  const getTheme = () => {
    switch (error.iconType) {
      case 'permission':
        return 'bg-red-50 border-red-200 text-red-900';
      case 'busy':
        return 'bg-amber-50 border-amber-200 text-amber-900';
      case 'hardware':
      default:
        return 'bg-surface-input border-surface-border text-text-primary';
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="absolute inset-0 z-20 flex flex-col items-center justify-center p-5 bg-surface-bg backdrop-blur-md text-center"
    >
      <div className={`p-4 rounded-full shadow-sm mb-4 bg-surface-card border ${getTheme().split(' ')[1]}`}>
        {getIcon()}
      </div>
      
      <h3 className="text-[16px] font-bold text-text-primary mb-2 leading-tight">
        {error.title}
      </h3>
      
      <p className="text-[13px] text-text-secondary mb-6 max-w-[240px] leading-relaxed">
        {error.description}
      </p>

      <button
        onClick={onRetry}
        className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-blue-600 text-white font-semibold text-sm shadow-md shadow-blue-200 transition-all active:scale-95 hover:bg-blue-700"
      >
        <PiArrowCounterClockwise className="h-4 w-4" />
        {t("retry")}
      </button>
    </motion.div>
  );
}
