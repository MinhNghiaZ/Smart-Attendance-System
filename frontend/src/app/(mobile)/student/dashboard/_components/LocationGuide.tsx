'use client';

import { useState } from 'react';
import { PiMapPin, PiCaretRight } from 'react-icons/pi';
import { useTranslations } from 'next-intl';
import LocationGuideModal from '@/components/LocationGuideModal';

export default function LocationGuide() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const tStudent = useTranslations('Student');

  return (
    <div className="px-5 mt-3">
      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => setIsModalOpen(true)}
        className="group relative w-full flex items-center justify-between p-4 bg-surface-card rounded-2xl shadow-sm border border-surface-border transition-all duration-200 hover:shadow-md hover:-translate-y-0.5 hover:border-surface-border/80 active:scale-[0.98] overflow-hidden"
      >
        <div className="absolute inset-0 bg-gradient-to-r from-blue-50/30 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
        <div className="relative flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100/80 text-blue-600 shadow-sm transition-colors group-hover:bg-blue-100">
            <PiMapPin className="h-5 w-5" />
          </div>
          <div className="text-left">
            <h4 className="text-[14px] font-bold text-text-primary leading-tight">
              {tStudent('LocationGuide.enableLocation')}
            </h4>
            <p className="mt-0.5 text-[12px] font-medium text-blue-600/80">
              {tStudent('LocationGuide.tapToView')}
            </p>
          </div>
        </div>
        <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-50/50 text-blue-400 transition-colors group-hover:bg-blue-100 group-hover:text-blue-600">
          <PiCaretRight className="h-4 w-4" />
        </div>
      </button>

      {/* Reusable Modal */}
      <LocationGuideModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
      />
    </div>
  );
}
