'use client';

import { PiCheck } from 'react-icons/pi';
import type { CheckinStep } from '../_types';
import { useLanguage } from '@/context/LanguageContext';

interface StepIndicatorProps {
  currentStep: CheckinStep;
}

export default function StepIndicator({ currentStep }: StepIndicatorProps) {
  const { t } = useLanguage();

  const steps = [
    { key: 'face' as const, label: t("stepFace") },
    { key: 'location' as const, label: t("stepLocation") },
  ];
  const getStepState = (stepKey: string) => {
    const stepOrder: CheckinStep[] = ['face', 'location', 'success'];
    const currentIndex = stepOrder.indexOf(currentStep);
    const stepIndex = stepOrder.indexOf(stepKey as CheckinStep);

    // For 'face' step: completed when we're at 'location' or 'success'
    // For 'location' step: completed when we're at 'success'
    if (stepKey === 'face') {
      if (currentIndex > 0) return 'completed';
      return 'active';
    }
    if (stepKey === 'location') {
      if (currentStep === 'success') return 'completed';
      if (currentStep === 'location') return 'active';
      return 'upcoming';
    }
    return 'upcoming';
  };

  return (
    <div className="px-6 py-4">
      <div className="flex items-center justify-between">
        {steps.map((step, index) => {
          const state = getStepState(step.key);
          return (
            <div key={step.key} className="flex items-center flex-1">
              {/* Step circle + label */}
              <div className="flex items-center gap-2.5">
                <div
                  className={`flex items-center justify-center w-8 h-8 rounded-full text-sm font-bold transition-all duration-500 ${
                    state === 'completed'
                      ? 'bg-emerald-500 text-white shadow-md shadow-emerald-200'
                      : state === 'active'
                        ? 'bg-blue-600 text-white shadow-md shadow-blue-200'
                        : 'bg-gray-100 text-gray-400'
                  }`}
                >
                  {state === 'completed' ? (
                    <PiCheck size={16} />
                  ) : (
                    index + 1
                  )}
                </div>
                <span
                  className={`text-xs font-semibold whitespace-nowrap transition-colors duration-300 ${
                    state === 'completed'
                      ? 'text-emerald-600'
                      : state === 'active'
                        ? 'text-blue-700'
                        : 'text-gray-400'
                  }`}
                >
                  {step.label}
                </span>
              </div>

              {/* Connector line */}
              {index < steps.length - 1 && (
                <div className="flex-1 mx-3 h-[2px] rounded-full overflow-hidden bg-gray-100">
                  <div
                    className={`h-full rounded-full transition-all duration-700 ease-out ${
                      getStepState(steps[index + 1].key) !== 'upcoming'
                        ? 'w-full bg-emerald-400'
                        : state === 'active' || state === 'completed'
                          ? 'w-1/2 bg-blue-400'
                          : 'w-0'
                    }`}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
