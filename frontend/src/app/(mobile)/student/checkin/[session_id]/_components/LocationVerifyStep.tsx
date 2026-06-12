'use client';

import { useEffect, useRef } from 'react';
import { PiMapPin, PiNavigationArrow, PiSpinner, PiCheckCircle, PiWifiHigh } from 'react-icons/pi';
import { motion } from 'framer-motion';
import type { LocationResult } from '../_types';
import { useLanguage } from '@/context/LanguageContext';

interface LocationVerifyStepProps {
  onVerify: () => void;
  isProcessing: boolean;
  result: LocationResult | null;
}

export default function LocationVerifyStep({
  onVerify,
  isProcessing,
  result,
}: LocationVerifyStepProps) {
  const isVerified = result?.verified === true;
  const hasTriggered = useRef(false);
  const { t } = useLanguage();

  useEffect(() => {
    if (!hasTriggered.current && !result && !isProcessing) {
      hasTriggered.current = true;
      onVerify();
    }
  }, [onVerify, result, isProcessing]);

  return (
    <motion.div
      initial={{ opacity: 0, x: 30 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -30 }}
      transition={{ duration: 0.35, ease: 'easeOut' }}
      className="px-5 py-4 flex flex-col items-center"
    >
      {/* Title */}
      <div className="text-center mb-8">
        <h2 className="text-lg font-bold text-gray-900">{t("locationVerifyTitle")}</h2>
        <p className="text-sm text-gray-500 mt-1">
          {t("locationVerifySubtitle")}
        </p>
      </div>

      {/* Minimalist Radar/Pin UI */}
      <div className="relative w-full flex justify-center py-10 mb-8">
        {/* Center pin with pulse */}
        <div className="relative flex items-center justify-center">
          {isVerified ? (
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              className="relative"
            >
              <div className="absolute -inset-8 rounded-full bg-emerald-400/20 animate-ping" style={{ animationDuration: '2s' }} />
              <div className="absolute -inset-4 rounded-full bg-emerald-400/30" />
              <div className="w-20 h-20 rounded-full bg-emerald-500 flex items-center justify-center shadow-lg shadow-emerald-300">
                <PiCheckCircle size={36} className="text-white" />
              </div>
            </motion.div>
          ) : isProcessing ? (
            <div className="relative">
              <div className="absolute -inset-8 rounded-full border-2 border-blue-400/50 animate-ping" style={{ animationDuration: '1.5s' }} />
              <div className="absolute -inset-4 rounded-full border border-blue-400/30" />
              <div className="w-20 h-20 rounded-full bg-blue-100 flex items-center justify-center shadow-md">
                <PiSpinner size={36} className="text-blue-600 animate-spin" />
              </div>
            </div>
          ) : (
            <div className="relative">
              <div className="absolute -inset-8 rounded-full bg-blue-400/10" />
              <div className="absolute -inset-4 rounded-full bg-blue-400/20" />
              <div className="w-20 h-20 rounded-full bg-blue-600 flex items-center justify-center shadow-lg shadow-blue-300">
                <PiMapPin size={36} className="text-white" />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Location info */}
      {result && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="w-full bg-gray-50 rounded-2xl p-4 mb-5 space-y-4 border border-gray-100 shadow-sm divide-y divide-gray-100"
        >
          {/* Network Check */}
          {result.networkVerified !== undefined && (
            <div className="flex items-start gap-3 pb-3">
              <div className={`flex items-center justify-center w-8 h-8 rounded-lg shrink-0 mt-0.5 ${result.networkVerified ? 'bg-emerald-100 text-emerald-600' : 'bg-red-100 text-red-600'}`}>
                <PiWifiHigh size={15} />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-gray-500 font-medium">{t("networkCheck")}</p>
                <p className={`text-sm font-semibold ${result.networkVerified ? 'text-emerald-700' : 'text-red-600'}`}>
                  {result.networkMessage || (result.networkVerified ? t("networkValid") : t("networkInvalid"))}
                </p>
                <p className="text-xs text-gray-500 mt-0.5">
                  {t("ipAddress")}: {result.networkIp || "Unknown"}
                </p>
              </div>
            </div>
          )}

          {/* GPS Check */}
          <div className={`flex items-start gap-3 ${result.networkVerified !== undefined ? 'pt-3' : ''}`}>
            <div className={`flex items-center justify-center w-8 h-8 rounded-lg shrink-0 mt-0.5 ${isVerified ? 'bg-emerald-100 text-emerald-600' : 'bg-red-100 text-red-600'}`}>
              <PiNavigationArrow size={15} />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-gray-500 font-medium">{t("distanceToRoom")}</p>
              <p className={`text-sm font-semibold ${isVerified ? 'text-emerald-700' : 'text-red-600'}`}>
                {result.distance} {t("meters")}
              </p>
              <p className="text-xs text-gray-500 mt-0.5">
                {t("locationAccuracy")}: {result.accuracy}m
              </p>
              <p className={`text-xs mt-0.5 font-medium ${isVerified ? 'text-emerald-600' : 'text-red-500'}`}>
                {result.message}
              </p>
            </div>
          </div>
        </motion.div>
      )}

      {/* Action button */}
      <button
        onClick={onVerify}
        disabled={isProcessing || isVerified}
        className="w-full h-[52px] rounded-2xl text-white font-bold text-[15px] transition-all duration-300 active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2 shadow-lg shadow-blue-200"
        style={{
          background: isVerified
            ? 'linear-gradient(135deg, #10b981, #059669)'
            : 'linear-gradient(135deg, #3b82f6, #1e40af)',
        }}
      >
        {isProcessing ? (
          <>
            <PiSpinner size={20} className="animate-spin" />
            {t("locating")}
          </>
        ) : isVerified ? (
          <>
            <PiCheckCircle size={20} />
            {t("locationVerified")}
          </>
        ) : (
          <>
            <PiNavigationArrow size={18} />
            {t("checkLocationNow")}
          </>
        )}
      </button>
    </motion.div>
  );
}
