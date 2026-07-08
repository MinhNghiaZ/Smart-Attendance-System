'use client';

import { useState } from 'react';
import { PiMapPin, PiCaretDown, PiCaretUp, PiDeviceMobile, PiCaretRight, PiAppleLogo, PiX } from 'react-icons/pi';
import { motion, AnimatePresence } from 'framer-motion';
import { useLanguage } from '@/context/LanguageContext';
import Image from 'next/image';

type Platform = 'android' | 'ios';

interface GuideStep {
  titleVi: string;
  titleEn: string;
  descVi: string;
  descEn: string;
  image: string;
}

const ANDROID_STEPS: GuideStep[] = [
  {
    titleVi: 'Mở Cài đặt Android',
    titleEn: 'Open Android Settings',
    descVi: 'Vào Cài đặt > Vị trí (Location) và bật định vị.',
    descEn: 'Go to Settings > Location and turn on location services.',
    image: '/assest/AndroidGuide/AndroidSetting.jpg',
  },
  {
    titleVi: 'Bật vị trí chính xác',
    titleEn: 'Enable precise location',
    descVi: 'Trong mục Vị trí, bật "Vị trí chính xác" (Precise Location) hoặc "Dùng GPS" để hệ thống nhận diện chính xác.',
    descEn: 'In Location settings, enable "Precise Location" or "Use GPS" for accurate positioning.',
    image: '/assest/AndroidGuide/Androidlocatin.jpg',
  },
  {
    titleVi: 'Cấp quyền cho Chrome',
    titleEn: 'Grant permission to Chrome',
    descVi: 'Vào Cài đặt > Ứng dụng > Chrome > Quyền > Vị trí > chọn "Cho phép khi sử dụng" và bật "Sử dụng vị trí chính xác".',
    descEn: 'Go to Settings > Apps > Chrome > Permissions > Location > select "Allow while using" and enable "Use precise location".',
    image: '/assest/AndroidGuide/AndroidChrome.jpg',
  },
  {
    titleVi: 'Kiểm tra độ chính xác GPS',
    titleEn: 'Verify GPS accuracy',
    descVi: 'Đảm bảo "Độ chính xác của Google" (Google Location Accuracy) được bật trong Cài đặt > Vị trí > Dịch vụ vị trí.',
    descEn: 'Ensure "Google Location Accuracy" is turned on in Settings > Location > Location Services.',
    image: '/assest/AndroidGuide/AndroidPrecise.jpg',
  },
];

const IOS_STEPS: GuideStep[] = [
  {
    titleVi: 'Mở Cài đặt iPhone',
    titleEn: 'Open iPhone Settings',
    descVi: 'Vào Cài đặt > Quyền riêng tư & Bảo mật > Dịch vụ định vị và bật.',
    descEn: 'Go to Settings > Privacy & Security > Location Services and turn on.',
    image: '/assest/IOSGuide/IOSSetting.jpg',
  },
  {
    titleVi: 'Cấp quyền cho Safari/Chrome',
    titleEn: 'Grant permission to Safari/Chrome',
    descVi: 'Trong Dịch vụ định vị, tìm Safari hoặc Chrome > chọn "Khi sử dụng ứng dụng".',
    descEn: 'In Location Services, find Safari or Chrome > select "While Using the App".',
    image: '/assest/IOSGuide/IOSSafari.jpg',
  },
  {
    titleVi: 'Bật vị trí chính xác',
    titleEn: 'Enable precise location',
    descVi: 'Trong cài đặt của Safari/Chrome, bật công tắc "Vị trí chính xác" (Precise Location).',
    descEn: 'In Safari/Chrome settings, turn on the "Precise Location" toggle.',
    image: '/assest/IOSGuide/IOSPrecise.jpg',
  },
  {
    titleVi: 'Bật Dịch vụ định vị',
    titleEn: 'Enable Location Services',
    descVi: 'Kiểm tra Dịch vụ định vị đã bật trong Cài đặt > Quyền riêng tư & Bảo mật.',
    descEn: 'Check that Location Services is enabled in Settings > Privacy & Security.',
    image: '/assest/IOSGuide/IOSLocation.jpg',
  },
  {
    titleVi: 'Cài đặt bảo mật',
    titleEn: 'Security settings',
    descVi: 'Đảm bảo không có cài đặt bảo mật nào chặn quyền truy cập vị trí của trình duyệt.',
    descEn: 'Make sure no security settings are blocking the browser\'s location access.',
    image: '/assest/IOSGuide/IOSSecure.jpg',
  },
  {
    titleVi: 'Phương án thay thế',
    titleEn: 'Alternative method',
    descVi: 'Nếu vẫn không được, thử tắt/bật lại Dịch vụ định vị hoặc khởi động lại thiết bị.',
    descEn: 'If it still doesn\'t work, try toggling Location Services off/on or restart the device.',
    image: '/assest/IOSGuide/IOSPlanB.jpg',
  },
];

export default function LocationGuide() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [activePlatform, setActivePlatform] = useState<Platform>('android');
  const [expandedStep, setExpandedStep] = useState<number | null>(0);
  const { language } = useLanguage();

  const steps = activePlatform === 'android' ? ANDROID_STEPS : IOS_STEPS;

  const toggleStep = (index: number) => {
    setExpandedStep(expandedStep === index ? null : index);
  };

  return (
    <div className="px-5 mt-6">
      {/* Trigger Button */}
      <button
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
              {language === 'vi' ? 'Hướng dẫn bật vị trí chính xác' : 'Enable Precise Location'}
            </h4>
            <p className="mt-0.5 text-[12px] font-medium text-blue-600/80">
              {language === 'vi' ? 'Nhấn để xem chi tiết' : 'Tap to view details'}
            </p>
          </div>
        </div>
        <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-50/50 text-blue-400 transition-colors group-hover:bg-blue-100 group-hover:text-blue-600">
          <PiCaretRight className="h-4 w-4" />
        </div>
      </button>

      {/* Modal Popup */}
      <AnimatePresence>
        {isModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-gray-900/40 backdrop-blur-sm p-4 sm:p-5"
            onClick={() => setIsModalOpen(false)}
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
                  {language === 'vi' ? 'Hướng dẫn GPS' : 'GPS Guide'}
                </h3>
                <button
                  onClick={() => setIsModalOpen(false)}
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
                    {language === 'vi'
                      ? 'Để hệ thống điểm danh hoạt động chính xác, bạn cần bật định vị chính xác (Precise Location) cho trình duyệt trên thiết bị di động.'
                      : 'For the attendance system to work accurately, you need to enable Precise Location for the browser on your mobile device.'}
                  </p>
                </div>

                {/* Platform toggle */}
                <div className="flex rounded-xl bg-surface-input/50 p-1 mb-4">
                  <button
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
                              {language === 'vi' ? step.titleVi : step.titleEn}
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
                                  {language === 'vi' ? step.descVi : step.descEn}
                                </p>
                                {/* Guide image */}
                                <div className="relative w-full rounded-xl overflow-hidden bg-surface-input border border-surface-border">
                                  <Image
                                    src={step.image}
                                    alt={language === 'vi' ? step.titleVi : step.titleEn}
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
    </div>
  );
}
