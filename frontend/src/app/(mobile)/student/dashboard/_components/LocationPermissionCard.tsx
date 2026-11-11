'use client';

import {
  useState,
  useEffect,
  useCallback,
  useRef,
  useImperativeHandle,
  forwardRef,
} from 'react';
import {
  PiCrosshair,
  PiCheckCircleFill,
  PiWarningCircleFill,
  PiSpinner,
  PiMapPinFill,
  PiShieldCheckBold,
  PiLockKeyBold,
} from 'react-icons/pi';
import { useTranslations } from 'next-intl';

// Tọa độ trung tâm khuôn viên trường ĐH Quốc tế Miền Đông (EIU)
// 81 Nam Kỳ Khởi Nghĩa, phường Bình Dương, TP.HCM.
// This campus check is guidance only; attendance uses the room geofence on the server.
const DEFAULT_EIU_CAMPUS = {
  name: 'ĐH Quốc tế Miền Đông (EIU)',
  lat: 11.052699176196278,
  lng: 106.6665865747929,
  radiusMeters: 800,
};

function calculateHaversineDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371e3;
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

export type PermissionStatusType = 'unknown' | 'prompt' | 'granted' | 'denied';

export interface LocationPermissionCardHandle {
  requestPermissionAndContinue: (onGranted: () => void) => void;
}

interface LocationPermissionCardProps {
  onPermissionChange?: (state: PermissionStatusType) => void;
}

const LocationPermissionCard = forwardRef<
  LocationPermissionCardHandle,
  LocationPermissionCardProps
>(function LocationPermissionCard({ onPermissionChange }, ref) {
  const t = useTranslations('Student.PreciseLocationModal');
  const cardRef = useRef<HTMLDivElement>(null);
  const pendingOnGrantedRef = useRef<(() => void) | null>(null);

  const [permissionState, setPermissionState] = useState<PermissionStatusType>('unknown');
  const [isHighlighted, setIsHighlighted] = useState(false);
  const [testState, setTestState] = useState<{
    status: 'idle' | 'requesting_permission' | 'measuring' | 'success' | 'warning' | 'error';
    message: string;
    accuracy?: number;
    distance?: number;
  }>({
    status: 'idle',
    message: '',
  });

  const updatePermissionState = useCallback(
    (nextState: PermissionStatusType) => {
      setPermissionState(nextState);
      onPermissionChange?.(nextState);

      if (nextState === 'granted' && pendingOnGrantedRef.current) {
        const callback = pendingOnGrantedRef.current;
        pendingOnGrantedRef.current = null;
        callback();
      }
    },
    [onPermissionChange],
  );

  const checkInitialPermission = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.permissions?.query) {
      updatePermissionState('prompt');
      return;
    }

    try {
      const status = await navigator.permissions.query({ name: 'geolocation' });
      updatePermissionState(status.state as PermissionStatusType);

      status.onchange = () => {
        updatePermissionState(status.state as PermissionStatusType);
      };
    } catch {
      updatePermissionState('prompt');
    }
  }, [updatePermissionState]);

  useEffect(() => {
    checkInitialPermission();
  }, [checkInitialPermission]);

  const handleRequestAndCheckGps = useCallback(
    (onGrantedCallback?: () => void) => {
      if (onGrantedCallback) {
        pendingOnGrantedRef.current = onGrantedCallback;
      }

      if (typeof window === 'undefined' || !('geolocation' in navigator)) {
        pendingOnGrantedRef.current = null;
        setTestState({
          status: 'error',
          message: t('errorUnsupported'),
        });
        return;
      }

      const isAlreadyGranted = permissionState === 'granted';
      setTestState({
        status: isAlreadyGranted ? 'measuring' : 'requesting_permission',
        message: t('btnCheckingGps'),
      });

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          updatePermissionState('granted');
          const accuracy = Math.round(pos.coords.accuracy);
          const userLat = pos.coords.latitude;
          const userLng = pos.coords.longitude;

          const campusLat = Number(process.env.NEXT_PUBLIC_CAMPUS_LAT) || DEFAULT_EIU_CAMPUS.lat;
          const campusLng = Number(process.env.NEXT_PUBLIC_CAMPUS_LNG) || DEFAULT_EIU_CAMPUS.lng;
          const campusRadius =
            Number(process.env.NEXT_PUBLIC_CAMPUS_RADIUS_METERS) ||
            DEFAULT_EIU_CAMPUS.radiusMeters;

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
            setTestState({
              status: 'warning',
              accuracy,
              distance,
              message: t('warningOutsideCampus', { distance: distanceFormatted, accuracy }),
            });
          }
        },
        (err) => {
          pendingOnGrantedRef.current = null;
          if (err.code === err.PERMISSION_DENIED) {
            updatePermissionState('denied');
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
    },
    [permissionState, t, updatePermissionState],
  );

  useImperativeHandle(
    ref,
    () => ({
      requestPermissionAndContinue: (onGranted: () => void) => {
        setIsHighlighted(true);
        cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        handleRequestAndCheckGps(onGranted);
        setTimeout(() => {
          setIsHighlighted(false);
        }, 2200);
      },
    }),
    [handleRequestAndCheckGps],
  );

  const isTesting =
    testState.status === 'requesting_permission' || testState.status === 'measuring';

  return (
    <div ref={cardRef} className="px-5 mt-4">
      <div
        className={`p-4 bg-surface-card border rounded-2xl shadow-sm space-y-3 transition-all duration-300 ${
          isHighlighted
            ? 'border-amber-400 ring-2 ring-amber-400/50'
            : 'border-surface-border'
        }`}
      >
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-bold text-text-primary flex items-center gap-1.5">
              <PiMapPinFill className="w-4 h-4 text-blue-600 shrink-0" />
              {t('permissionStatusTitle')}
            </span>

            {permissionState === 'granted' ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-100 px-2.5 py-0.5 rounded-full shrink-0">
                <PiShieldCheckBold className="w-3 h-3" />
                {t('statusGranted')}
              </span>
            ) : permissionState === 'denied' ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 bg-rose-100 px-2.5 py-0.5 rounded-full shrink-0">
                <PiLockKeyBold className="w-3 h-3" />
                {t('statusDenied')}
              </span>
            ) : (
              <span className="text-[11px] font-medium text-text-secondary bg-surface-input px-2.5 py-0.5 rounded-full shrink-0">
                {t('statusNotRequested')}
              </span>
            )}
          </div>
          <p className="text-[11.5px] text-text-secondary leading-relaxed">
            {t('warningDesc')}
          </p>
        </div>

        <button
          type="button"
          onClick={() => handleRequestAndCheckGps()}
          disabled={isTesting}
          className={`w-full py-2.5 px-3 rounded-xl font-semibold text-xs flex items-center justify-center gap-2 transition-all shadow-sm disabled:opacity-60 text-white cursor-pointer ${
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

        {testState.status !== 'idle' && (
          <div
            className={`p-2.5 rounded-xl text-xs flex items-start gap-2 ${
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
    </div>
  );
});

export default LocationPermissionCard;
