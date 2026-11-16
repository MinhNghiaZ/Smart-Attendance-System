'use client';

import { useState } from 'react';
import { PiMapPin, PiDeviceMobile, PiAppleLogo, PiX } from 'react-icons/pi';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslations, useLocale } from 'next-intl';
import Image from 'next/image';
import { ANDROID_STEPS, IOS_STEPS } from '@/lib/constants/location-guide';
import { detectPlatform, type MobilePlatform } from '@/lib/utils/devicePlatform';

interface LocationGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialPlatform?: MobilePlatform;
}

export default function LocationGuideModal({
  isOpen,
  onClose,
  initialPlatform,
}: LocationGuideModalProps) {
  const [selectedPlatform, setSelectedPlatform] = useState<MobilePlatform | null>(null);
  const tStudent = useTranslations('Student');
  const locale = useLocale();

  const activePlatform = selectedPlatform ?? initialPlatform ?? detectPlatform();
  const steps = activePlatform === 'android' ? ANDROID_STEPS : IOS_STEPS;

  const handleClose = () => {
    setSelectedPlatform(null);
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-gray-900/40 backdrop-blur-sm p-4 sm:p-5"
          onClick={handleClose}
        >
          <motion.div
            initial={{ scale: 0.95, opacity: 0, y: 10 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.95, opacity: 0, y: 10 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-surface-bg rounded-2xl w-full max-w-md max-h-[85vh] flex flex-col shadow-2xl overflow-hidden"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between p-4 bg-surface-card border-b border-surface-border shrink-0">
              <h3 className="text-[15px] font-bold text-text-primary flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-100">
                  <PiMapPin className="h-4 w-4 text-blue-600" />
                </span>
                {tStudent('LocationGuide.gpsGuide')}
              </h3>
              <button
                type="button"
                onClick={handleClose}
                aria-label={locale === 'en' ? 'Close' : 'Đóng'}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-input text-text-muted hover:bg-surface-card-hover transition-colors cursor-pointer"
              >
                <PiX className="h-4 w-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="overflow-y-auto p-4 sm:p-5 trans-color">
              {/* Intro text */}
              <div className="rounded-xl bg-blue-50/80 border border-blue-100 p-3.5 mb-4">
                <p className="text-[12.5px] text-blue-800 leading-relaxed">
                  {tStudent('LocationGuide.gpsIntro')}
                </p>
              </div>

              {/* Platform toggle */}
              <div className="flex rounded-xl bg-surface-input/50 p-1 mb-4">
                <button
                  type="button"
                  onClick={() => setSelectedPlatform('android')}
                  className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-[13px] font-semibold transition-all duration-200 cursor-pointer ${
                    activePlatform === 'android'
                      ? 'bg-surface-card text-text-primary shadow-sm'
                      : 'text-text-muted hover:text-text-secondary'
                  }`}
                >
                  <PiDeviceMobile className="h-4 w-4" />
                  Android
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedPlatform('ios')}
                  className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-[13px] font-semibold transition-all duration-200 cursor-pointer ${
                    activePlatform === 'ios'
                      ? 'bg-surface-card text-text-primary shadow-sm'
                      : 'text-text-muted hover:text-text-secondary'
                  }`}
                >
                  <PiAppleLogo className="h-4 w-4" />
                  iPhone
                </button>
              </div>

              {/* Steps (Always fully expanded, scrollable, non-collapsible) */}
              <motion.div
                className="flex flex-col gap-3 pb-2"
                key={activePlatform}
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.25 }}
              >
                {steps.map((step, index) => {
                  const title = locale === 'en' ? step.titleEn : step.titleVi;
                  const desc = locale === 'en' ? step.descEn : step.descVi;

                  return (
                    <div
                      key={`${activePlatform}-step-${index + 1}`}
                      className="rounded-xl bg-surface-card shadow-sm border border-surface-border overflow-hidden"
                    >
                      {/* Step header (locked, non-collapsible) */}
                      <div className="flex items-center gap-3 p-3.5 bg-surface-card/60 border-b border-surface-border/50">
                        <div
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[12px] font-bold text-white shadow-sm"
                          style={{
                            background: 'linear-gradient(135deg, #3b82f6 0%, #1e40af 100%)',
                          }}
                        >
                          {index + 1}
                        </div>
                        <div className="flex-1 min-w-0">
                          <h4 className="text-[13px] font-bold text-text-primary leading-snug">
                            {title}
                          </h4>
                        </div>
                      </div>

                      {/* Step content (always open) */}
                      <div className="p-3.5 space-y-3">
                        <p className="text-[12px] text-text-secondary leading-relaxed">
                          {desc}
                        </p>
                        {/* Guide image */}
                        <div className="relative w-full rounded-xl overflow-hidden bg-surface-input border border-surface-border">
                          <Image
                            src={step.image}
                            alt={title}
                            width={400}
                            height={600}
                            className="w-full h-auto object-contain"
                            unoptimized
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </motion.div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
