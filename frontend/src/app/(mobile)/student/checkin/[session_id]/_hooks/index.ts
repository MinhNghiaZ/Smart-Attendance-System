'use client';

import { useState, useCallback } from 'react';
import type { CheckinStep, FaceResult, LocationResult } from '../_types';
import { simulateLocationVerify } from '../_utils';
import toast from 'react-hot-toast';
import { useLanguage } from '@/context/LanguageContext';

/**
 * Hook quản lý luồng điểm danh 2 lớp: Face → Location → Success.
 *
 * ⚠️ SECURITY: GPS check được thực hiện HOÀN TOÀN trên server.
 * Client chỉ thu thập raw coordinates và gửi lên.
 * Client KHÔNG ĐƯỢC biết tọa độ phòng học hay bán kính cho phép.
 */
export function useCheckin() {
  const { t } = useLanguage();
  const [currentStep, setCurrentStep] = useState<CheckinStep>('face');
  const [faceResult, setFaceResult] = useState<FaceResult | null>(null);
  const [locationResult, setLocationResult] = useState<LocationResult | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleFaceVerify = useCallback(async () => {
    setIsProcessing(true);
    try {
      // TODO: Kết nối API thật — gửi ảnh lên server để AI Service verify
      // Hiện tại mock thành công
      const result: FaceResult = {
        verified: true,
        confidence: 0.98,
        message: t("faceVerifySuccess"),
      };
      setFaceResult(result);
      if (result.verified) {
        setTimeout(() => {
          setCurrentStep('location');
        }, 600);
      }
    } finally {
      setIsProcessing(false);
    }
  }, []);

  const handleResetFaceVerify = useCallback(() => {
    setFaceResult(null);
  }, []);

  /**
   * Thu thập raw GPS từ browser → gửi lên server để xác thực.
   * Server sẽ tự lấy tọa độ phòng từ DB và tính khoảng cách.
   *
   * ⚠️ KHÔNG tính distance hay check withinRange ở client.
   */
  const handleLocationVerify = useCallback(() => {
    setIsProcessing(true);
    setLocationResult(null);

    if (!('geolocation' in navigator)) {
      toast.error(t("browserNoGPS"));
      setIsProcessing(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude, accuracy } = position.coords;

        try {
          // Gửi raw GPS lên server — server tự validate
          // TODO: Thay bằng API thật: POST /api/attendance/verify-location
          const serverResult = await simulateLocationVerify(
            latitude,
            longitude,
            accuracy,
            '1', // session_id — sẽ lấy từ params khi kết nối thật
          );

          const result: LocationResult = {
            verified: serverResult.verified,
            latitude,
            longitude,
            accuracy: Math.round(accuracy),
            distance: serverResult.distance,
            message: serverResult.verified ? t("locationVerified") : serverResult.message,
            networkVerified: serverResult.networkVerified,
            networkIp: serverResult.networkIp,
            networkMessage: serverResult.networkMessage,
          };

          setLocationResult(result);
          setIsProcessing(false);

          if (serverResult.verified) {
            toast.success(t("locationVerifySuccessToast"));
            setTimeout(() => {
              setCurrentStep('success');
            }, 1500);
          } else {
            toast.error(serverResult.message || t("locationInvalidToast"));
          }
        } catch (error: any) {
          setIsProcessing(false);
          toast.error(t("locationServerErrToast"));
        }
      },
      (error) => {
        setIsProcessing(false);
        switch (error.code) {
          case error.PERMISSION_DENIED:
            toast.error(t("locationPermDenied"));
            break;
          case error.POSITION_UNAVAILABLE:
            toast.error(t("locationUnavailable"));
            break;
          case error.TIMEOUT:
            toast.error(t("locationTimeout"));
            break;
          default:
            toast.error(t("locationUnknownErr"));
            break;
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      }
    );
  }, [t]);

  return {
    currentStep,
    faceResult,
    locationResult,
    isProcessing,
    handleFaceVerify,
    handleResetFaceVerify,
    handleLocationVerify,
  };
}
