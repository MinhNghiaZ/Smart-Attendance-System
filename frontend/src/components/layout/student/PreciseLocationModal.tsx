'use client';

import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Image from 'next/image';
import {
  PiCrosshair,
  PiDeviceMobile,
  PiAppleLogo,
  PiCheckCircleFill,
  PiWarningCircleFill,
  PiX,
  PiSpinner,
  PiMapPinFill,
  PiCompassBold,
  PiShieldCheckBold,
  PiLockKeyBold,
  PiCameraBold,
  PiCaretDown,
  PiCaretUp,
} from 'react-icons/pi';
import { useTranslations, useLocale } from 'next-intl';
import { User } from '@/lib/types/api';
import { ANDROID_STEPS, IOS_STEPS, type GuideStep } from '@/lib/constants/location-guide';

const STORAGE_KEY = 'smart_attendance_precise_location_dismissed';

// Tọa độ trung tâm khuôn viên trường ĐH Quốc tế Miền Đông (EIU)
// 81 Nam Kỳ Khởi Nghĩa, phường Bình Dương, TP.HCM.
// Campus center verified by the user on Google Maps.
// This campus check is guidance only; attendance uses the room geofence on the server.
const DEFAULT_EIU_CAMPUS = {
  name: 'ĐH Quốc tế Miền Đông (EIU)',
  lat: 11.052699176196278,
  lng: 106.6665865747929,
  radiusMeters: 800, // Bán kính 800m bao trọn toàn bộ khuôn viên trường EIU
};

function calculateHaversineDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371e3; // Bán kính trái đất (mét)
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

interface PreciseLocationModalProps {
  user?: User | null;
  isImmersivePage?: boolean;
}

type PermissionStatusType = 'unknown' | 'prompt' | 'granted' | 'denied';

export default function PreciseLocationModal({
  user,
  isImmersivePage = false,
}: PreciseLocationModalProps) {
  const t = useTranslations('Student.PreciseLocationModal');
  const locale = useLocale();

  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'ios' | 'android'>('ios');
  const [dontShowAgain, setDontShowAgain] = useState(false);
  const [showPhotoGuide, setShowPhotoGuide] = useState(false);
  const [expandedPhotoStep, setExpandedPhotoStep] = useState<number | null>(0);
  const [permissionState, setPermissionState] = useState<PermissionStatusType>('unknown');
  const [testState, setTestState] = useState<{
    status: 'idle' | 'requesting_permission' | 'measuring' | 'success' | 'warning' | 'error';
    message: string;
    accuracy?: number;
    distance?: number;
  }>({
    status: 'idle',
    message: '',
  });

  // Tự động phát hiện OS của người dùng
  useEffect(() => {
    if (typeof navigator !== 'undefined') {
      const ua = navigator.userAgent || '';
      if (/android/i.test(ua)) {
        setActiveTab('android');
      } else if (/iphone|ipad|ipod/i.test(ua)) {
        setActiveTab('ios');
      }
    }
  }, []);

  // Kiểm tra trạng thái quyền vị trí ban đầu qua Permissions API
  const checkInitialPermission = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.permissions?.query) {
      setPermissionState('prompt');
      return;
    }

    try {
      const status = await navigator.permissions.query({ name: 'geolocation' });
      setPermissionState(status.state as PermissionStatusType);

      // Lắng nghe khi người dùng thay đổi quyền trong trình duyệt
      status.onchange = () => {
        setPermissionState(status.state as PermissionStatusType);
      };
    } catch {
      setPermissionState('prompt');
    }
  }, []);

  useEffect(() => {
    checkInitialPermission();
  }, [checkInitialPermission]);

  // Chỉ hiển thị cho học sinh đã đăng ký khuôn mặt và chưa chọn "Không nhắc lại"
  useEffect(() => {
    if (isImmersivePage) {
      setIsOpen(false);
      return;
    }

    if (!user || user.role !== 'student') {
      setIsOpen(false);
      return;
    }

    // Kiểm tra điều kiện: ĐÃ ĐĂNG KÝ KHUÔN MẶT
    const hasFace = Boolean(user.hasRegisteredFace || user.hasFaceRegistered);
    if (!hasFace) {
      setIsOpen(false);
      return;
    }

    // Kiểm tra localStorage
    if (typeof window !== 'undefined') {
      const isDismissed = localStorage.getItem(STORAGE_KEY) === 'true';
      if (!isDismissed) {
        const timer = setTimeout(() => {
          setIsOpen(true);
        }, 600);
        return () => clearTimeout(timer);
      }
    }
  }, [user, isImmersivePage]);

  // Xử lý đóng modal
  const handleClose = () => {
    if (dontShowAgain && typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, 'true');
    }
    setIsOpen(false);
  };

  // Bước 1: Xin quyền trước -> Bước 2: Đo độ chính xác GPS
  const handleRequestAndCheckGps = () => {
    if (typeof window === 'undefined' || !('geolocation' in navigator)) {
      setTestState({
        status: 'error',
        message: t('errorUnsupported'),
      });
      return;
    }

    // Nếu chưa cấp quyền: chuyển sang trạng thái đang yêu cầu quyền
    const isAlreadyGranted = permissionState === 'granted';
    setTestState({
      status: isAlreadyGranted ? 'measuring' : 'requesting_permission',
      message: isAlreadyGranted ? t('btnCheckingGps') : t('btnCheckingGps'),
    });

    // Kích hoạt getCurrentPosition với High Accuracy
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPermissionState('granted');
        const accuracy = Math.round(pos.coords.accuracy);
        const userLat = pos.coords.latitude;
        const userLng = pos.coords.longitude;

        // Tọa độ kiểm tra: ưu tiên biến môi trường NEXT_PUBLIC_CAMPUS_* (cho phép đổi nhanh khi dev/test ở nhà),
        // mặc định là tọa độ chuẩn khuôn viên trường EIU Bình Dương.
        const campusLat = Number(process.env.NEXT_PUBLIC_CAMPUS_LAT) || DEFAULT_EIU_CAMPUS.lat;
        const campusLng = Number(process.env.NEXT_PUBLIC_CAMPUS_LNG) || DEFAULT_EIU_CAMPUS.lng;
        const campusRadius = Number(process.env.NEXT_PUBLIC_CAMPUS_RADIUS_METERS) || DEFAULT_EIU_CAMPUS.radiusMeters;

        const distance = calculateHaversineDistance(userLat, userLng, campusLat, campusLng);
        const distanceFormatted =
          distance >= 1000 ? `${(distance / 1000).toFixed(1)} km` : `${distance} m`;

        const isInsideCampus = distance <= campusRadius;
        const isHighAccuracy = accuracy <= 50;

        if (isInsideCampus && isHighAccuracy) {
          setTestState({
            status: 'success',
            accuracy,
            distance,
            message: t('successAccuracy', { distance: distanceFormatted, accuracy }),
          });
        } else if (!isHighAccuracy) {
          setTestState({
            status: 'warning',
            accuracy,
            distance,
            message: t('warningLowAccuracy', { accuracy }),
          });
        } else {
          // GPS độ chính xác cao nhưng tọa độ thực tế đang ở ngoài khuôn viên trường
          setTestState({
            status: 'warning',
            accuracy,
            distance,
            message: t('warningOutsideCampus', { distance: distanceFormatted, accuracy }),
          });
        }
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setPermissionState('denied');
          setTestState({
            status: 'error',
            message: t('errorDenied'),
          });
        } else if (err.code === err.TIMEOUT) {
          setTestState({
            status: 'error',
            message: t('errorTimeout'),
          });
        } else {
          setTestState({
            status: 'error',
            message: err.message || t('errorDenied'),
          });
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: 12000,
      },
    );
  };

  const isTesting = testState.status === 'requesting_permission' || testState.status === 'measuring';

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/60 backdrop-blur-sm">
          {/* Backdrop click */}
          <div className="absolute inset-0" onClick={handleClose} />

          {/* Modal Container */}
          <motion.div
            initial={{ opacity: 0, y: 40, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 40, scale: 0.96 }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            className="relative w-full max-w-[440px] bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden z-10 max-h-[92vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header Banner */}
            <div className="relative bg-gradient-to-br from-blue-600 via-indigo-600 to-blue-700 px-5 pt-6 pb-5 text-white">
              {/* Close Button */}
              <button
                onClick={handleClose}
                className="absolute top-4 right-4 p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white/80 hover:text-white transition-colors"
                aria-label="Close"
              >
                <PiX className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-2.5 mb-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-400 text-amber-950 shadow-sm">
                  <PiCompassBold className="w-3.5 h-3.5" />
                  {t('badgeRequired')}
                </span>
                <span className="text-xs text-blue-100 font-medium">{t('studentSubtitle')}</span>
              </div>

              <h2 className="text-lg font-bold leading-snug flex items-center gap-2">
                <PiCrosshair className="w-5 h-5 text-amber-300 shrink-0 animate-pulse" />
                {t('title')}
              </h2>
              <p className="text-xs text-blue-100/90 mt-1 leading-relaxed">
                {t('desc')}
              </p>
            </div>

            {/* Scrollable Body */}
            <div className="p-4 sm:p-5 overflow-y-auto space-y-4 text-slate-700 text-xs sm:text-sm">
              {/* Warning Alert */}
              <div className="p-3 bg-amber-50 border border-amber-200/80 rounded-xl flex items-start gap-2.5 text-amber-900">
                <PiWarningCircleFill className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="text-xs leading-relaxed">
                  <p className="font-semibold text-amber-950">{t('warningTitle')}</p>
                  <p className="mt-0.5 text-amber-800">
                    {t('warningDesc')}
                  </p>
                </div>
              </div>

              {/* Permission & Precision Live Testing Card */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <PiMapPinFill className="w-4 h-4 text-blue-600" />
                    {t('permissionStatusTitle')}
                  </span>

                  {/* Trạng thái quyền hiện tại */}
                  {permissionState === 'granted' ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                      <PiShieldCheckBold className="w-3 h-3" />
                      {t('statusGranted')}
                    </span>
                  ) : permissionState === 'denied' ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 bg-rose-100 px-2 py-0.5 rounded-full">
                      <PiLockKeyBold className="w-3 h-3" />
                      {t('statusDenied')}
                    </span>
                  ) : (
                    <span className="text-[11px] font-medium text-slate-500 bg-slate-200/70 px-2 py-0.5 rounded-full">
                      {t('statusNotRequested')}
                    </span>
                  )}
                </div>

                {/* Nút hành động theo 2 bước: Hỏi quyền trước -> Sau đó đo đạc */}
                <button
                  type="button"
                  onClick={handleRequestAndCheckGps}
                  disabled={isTesting}
                  className={`w-full py-2.5 px-3 rounded-lg font-medium text-xs flex items-center justify-center gap-2 transition-all shadow-sm disabled:opacity-60 text-white ${
                    permissionState === 'denied'
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : permissionState === 'granted'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-blue-600 hover:bg-blue-700 active:scale-[0.98]'
                  }`}
                >
                  {isTesting ? (
                    <>
                      <PiSpinner className="w-4 h-4 animate-spin" />
                      {t('btnCheckingGps')}
                    </>
                  ) : permissionState === 'denied' ? (
                    <>
                      <PiLockKeyBold className="w-4 h-4" />
                      {t('btnRetryAfterSettings')}
                    </>
                  ) : permissionState === 'granted' ? (
                    <>
                      <PiCrosshair className="w-4 h-4" />
                      {testState.status === 'success' || testState.status === 'warning'
                        ? t('btnRecheckAccuracy')
                        : t('btnCheckAccuracy')}
                    </>
                  ) : (
                    <>
                      <PiMapPinFill className="w-4 h-4 text-amber-300" />
                      {t('btnRequestPermission')}
                    </>
                  )}
                </button>

                {/* Kết quả kiểm tra thời gian thực */}
                {testState.status !== 'idle' && (
                  <div
                    className={`p-2.5 rounded-lg text-xs flex items-start gap-2 ${
                      testState.status === 'success'
                        ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                        : testState.status === 'warning'
                        ? 'bg-amber-50 text-amber-900 border border-amber-200'
                        : testState.status === 'error'
                        ? 'bg-rose-50 text-rose-900 border border-rose-200'
                        : 'bg-blue-50 text-blue-900 border border-blue-200'
                    }`}
                  >
                    {testState.status === 'success' && (
                      <PiCheckCircleFill className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    )}
                    {testState.status === 'warning' && (
                      <PiWarningCircleFill className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    )}
                    {testState.status === 'error' && (
                      <PiWarningCircleFill className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    )}
                    <span className="leading-relaxed">{testState.message}</span>
                  </div>
                )}
              </div>

              {/* OS Guide Tabs */}
              <div>
                <p className="text-xs font-bold text-slate-800 mb-2">
                  {t('tabTitle')}
                </p>

                <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl mb-3">
                  <button
                    type="button"
                    onClick={() => setActiveTab('ios')}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                      activeTab === 'ios'
                        ? 'bg-white text-blue-700 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <PiAppleLogo className="w-4 h-4" />
                    {t('tabIos')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('android')}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                      activeTab === 'android'
                        ? 'bg-white text-blue-700 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <PiDeviceMobile className="w-4 h-4" />
                    {t('tabAndroid')}
                  </button>
                </div>

                {activeTab === 'ios' ? (
                  <div className="space-y-2 p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700">
                    <div className="flex gap-2">
                      <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center shrink-0 text-[11px]">
                        1
                      </span>
                      <div>
                        <b>{t('iosStep1Title')}</b> {t('iosStep1Desc')}{' '}
                        <span className="inline-block px-1.5 py-0.5 bg-blue-100 text-blue-800 rounded font-semibold text-[11px]">
                          {t('iosStep1Badge')}
                        </span>{' '}
                        {t('iosStep1Suffix')}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center shrink-0 text-[11px]">
                        2
                      </span>
                      <div>
                        <b>{t('iosStep2Title')}</b> {t('iosStep2Desc')}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2 p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700">
                    <div className="flex gap-2">
                      <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center shrink-0 text-[11px]">
                        1
                      </span>
                      <div>
                        <b>{t('androidStep1Title')}</b> {t('androidStep1Desc')}{' '}
                        <span className="inline-block px-1.5 py-0.5 bg-blue-100 text-blue-800 rounded font-semibold text-[11px]">
                          {t('androidStep1Badge')}
                        </span>{' '}
                        {t('androidStep1Suffix')}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center shrink-0 text-[11px]">
                        2
                      </span>
                      <div>
                        <b>{t('androidStep2Title')}</b> {t('androidStep2Desc')}
                      </div>
                    </div>
                  </div>
                )}

                {/* Nút mở Modal xem ảnh chụp màn hình từng bước */}
                <button
                  type="button"
                  onClick={() => {
                    setExpandedPhotoStep(0);
                    setShowPhotoGuide(true);
                  }}
                  className="w-full mt-3 py-2.5 px-3 rounded-xl border border-blue-200 bg-blue-50/80 hover:bg-blue-100 text-blue-700 text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm active:scale-[0.98]"
                >
                  <PiCameraBold className="w-4 h-4 text-blue-600" />
                  <span>{t('btnViewPhotoGuide')}</span>
                </button>
              </div>
            </div>

            {/* Pinned Footer with "Don't show again" Checkbox and Action */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-col gap-3">
              <label className="flex items-center gap-2 cursor-pointer select-none text-xs text-slate-600 hover:text-slate-900 transition-colors">
                <input
                  type="checkbox"
                  checked={dontShowAgain}
                  onChange={(e) => setDontShowAgain(e.target.checked)}
                  className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-slate-300"
                />
                <span className="font-medium">
                  {t('checkboxDontRemind')}
                </span>
              </label>

              <button
                type="button"
                onClick={handleClose}
                className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 active:scale-[0.98] text-white font-bold text-sm shadow-md shadow-blue-500/20 transition-all flex items-center justify-center gap-1.5"
              >
                {t('btnUnderstood')}
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Sub-modal: Hướng dẫn chi tiết có ảnh chụp màn hình */}
      {showPhotoGuide && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-5 bg-slate-950/70 backdrop-blur-sm">
          <div className="absolute inset-0" onClick={() => setShowPhotoGuide(false)} />
          <motion.div
            initial={{ scale: 0.95, opacity: 0, y: 15 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.95, opacity: 0, y: 15 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[420px] max-h-[88vh] bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col z-10"
          >
            {/* Header */}
            <div className="p-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-blue-600 flex items-center justify-center text-white">
                  <PiCameraBold className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold leading-tight">{t('photoGuideTitle')}</h3>
                  <p className="text-[11px] text-slate-300">
                    {activeTab === 'ios' ? 'iOS (Safari)' : 'Android (Chrome)'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowPhotoGuide(false)}
                className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
              >
                <PiX className="w-4 h-4" />
              </button>
            </div>

            {/* Tabs chuyển đổi trong photo guide */}
            <div className="px-4 pt-3 pb-1 bg-slate-50 border-b border-slate-200">
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-200/80 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('ios');
                    setExpandedPhotoStep(0);
                  }}
                  className={`py-1.5 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                    activeTab === 'ios'
                      ? 'bg-white text-blue-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <PiAppleLogo className="w-3.5 h-3.5" />
                  {t('tabIos')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('android');
                    setExpandedPhotoStep(0);
                  }}
                  className={`py-1.5 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                    activeTab === 'android'
                      ? 'bg-white text-blue-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <PiDeviceMobile className="w-3.5 h-3.5" />
                  {t('tabAndroid')}
                </button>
              </div>
            </div>

            {/* Danh sách các bước kèm ảnh */}
            <div className="overflow-y-auto p-4 space-y-3 flex-1 bg-slate-50/50">
              {(activeTab === 'android' ? ANDROID_STEPS : IOS_STEPS).map((step, idx) => {
                const isExpanded = expandedPhotoStep === idx;
                const title = locale === 'vi' ? step.titleVi : step.titleEn;
                const desc = locale === 'vi' ? step.descVi : step.descEn;

                return (
                  <div
                    key={idx}
                    className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedPhotoStep(isExpanded ? null : idx)}
                      className="w-full p-3 flex items-center justify-between text-left hover:bg-slate-50 transition-colors"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center shrink-0 text-[11px]">
                          {idx + 1}
                        </span>
                        <span className="text-xs font-bold text-slate-800">{title}</span>
                      </div>
                      {isExpanded ? (
                        <PiCaretUp className="w-4 h-4 text-slate-400" />
                      ) : (
                        <PiCaretDown className="w-4 h-4 text-slate-400" />
                      )}
                    </button>

                    {isExpanded && (
                      <div className="px-3 pb-3 pt-1 border-t border-slate-100 space-y-2">
                        <p className="text-xs text-slate-600 leading-relaxed">{desc}</p>
                        <div className="relative w-full rounded-lg overflow-hidden border border-slate-200 bg-slate-100 shadow-inner flex justify-center">
                          <Image
                            src={step.image}
                            alt={title}
                            width={320}
                            height={560}
                            className="w-full max-h-[340px] object-contain rounded-md"
                            priority={idx === 0}
                            unoptimized
                          />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Footer */}
            <div className="p-3 bg-white border-t border-slate-200 shrink-0">
              <button
                type="button"
                onClick={() => setShowPhotoGuide(false)}
                className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md shadow-blue-500/20 transition-all flex items-center justify-center"
              >
                {t('closePhotoGuide')}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
