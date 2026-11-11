'use client';

import { useState } from 'react';
import { PiMapPin, PiCaretDown, PiCaretUp, PiDeviceMobile, PiAppleLogo, PiX } from 'react-icons/pi';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslations } from 'next-intl';
import Image from 'next/image';
import { ANDROID_STEPS, IOS_STEPS } from '@/lib/constants/location-guide';

type Platform = 'android' | 'ios';

interface LocationGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function LocationGuideModal({ isOpen, onClose }: LocationGuideModalProps) {
  const [activePlatform, setActivePlatform] = useState<Platform>('android');
  const [expandedStep, setExpandedStep] = useState<number | null>(0);
  const tStudent = useTranslations('Student');

  const steps = activePlatform === 'android' ? ANDROID_STEPS : IOS_STEPS;

  const toggleStep = (index: number) => {
    setExpandedStep(expandedStep === index ? null : index);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-gray-900/40 backdrop-blur-sm p-4 sm:p-5"
          onClick={onClose}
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
                onClick={onClose}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-input text-text-muted hover:bg-surface-card-hover transition-colors"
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
                  onClick={() => {
                    setActivePlatform('android');
                    setExpandedStep(0);
                  }}
                  className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-[13px] font-semibold transition-all duration-200 ${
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
                  onClick={() => {
                    setActivePlatform('ios');
                    setExpandedStep(0);
                  }}
                  className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-[13px] font-semibold transition-all duration-200 ${
                    activePlatform === 'ios'
                      ? 'bg-surface-card text-text-primary shadow-sm'
                      : 'text-text-muted hover:text-text-secondary'
                  }`}
                >
                  <PiAppleLogo className="h-4 w-4" />
                  iPhone
                </button>
              </div>

              {/* Steps */}
              <motion.div
                className="flex flex-col gap-2 pb-2"
                key={activePlatform}
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.3 }}
              >
                {steps.map((step, index) => {
                  const isExpanded = expandedStep === index;
                  return (
                    <div
                      key={index}
                      className="rounded-xl bg-surface-card shadow-sm border border-surface-border overflow-hidden transition-all duration-200"
                    >
                      {/* Step header */}
                      <button
                        type="button"
                        onClick={() => toggleStep(index)}
                        className="w-full flex items-center gap-3 p-3.5 text-left transition-colors hover:bg-surface-card-hover"
                      >
                        <div
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[12px] font-bold text-white"
                          style={{
                            background: 'linear-gradient(135deg, #3b82f6 0%, #1e40af 100%)',
                          }}
                        >
                          {index + 1}
                        </div>
                        <div className="flex-1 min-w-0">
                          <h4 className="text-[13px] font-bold text-text-primary truncate">
                            {tStudent(`LocationGuide.${activePlatform}.step${index + 1}.title` as any)}
                          </h4>
                        </div>
                        {isExpanded ? (
                          <PiCaretUp className="h-4 w-4 text-text-secondary shrink-0" />
                        ) : (
                          <PiCaretDown className="h-4 w-4 text-text-secondary shrink-0" />
                        )}
                      </button>

                      {/* Step content */}
                      <AnimatePresence initial={false}>
                        {isExpanded && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.25, ease: 'easeInOut' }}
                            className="overflow-hidden"
                          >
                            <div className="px-3.5 pb-4">
                              <p className="text-[12px] text-text-secondary leading-relaxed mb-3">
                                {tStudent(`LocationGuide.${activePlatform}.step${index + 1}.desc` as any)}
                              </p>
                              {/* Guide image */}
                              <div className="relative w-full rounded-xl overflow-hidden bg-surface-input border border-surface-border">
                                <Image
                                  src={step.image}
                                  alt={tStudent(`LocationGuide.${activePlatform}.step${index + 1}.title` as any)}
                                  width={400}
                                  height={600}
                                  className="w-full h-auto object-contain"
                                  unoptimized
                                />
                              </div>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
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
