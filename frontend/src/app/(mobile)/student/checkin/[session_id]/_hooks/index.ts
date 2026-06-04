'use client';

import { useState, useCallback } from 'react';
import type { CheckinStep, FaceResult, LocationResult } from '../_types';
import { simulateLocationVerify } from '../_utils';
import toast from 'react-hot-toast';

/**
 * Hook quản lý luồng điểm danh 2 lớp: Face → Location → Success.
 *
 * ⚠️ SECURITY: GPS check được thực hiện HOÀN TOÀN trên server.
 * Client chỉ thu thập raw coordinates và gửi lên.
 * Client KHÔNG ĐƯỢC biết tọa độ phòng học hay bán kính cho phép.
 */
export function useCheckin() {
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
        message: 'Khuôn mặt hợp lệ',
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
      toast.error('Trình duyệt của bạn không hỗ trợ lấy vị trí GPS.');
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
            message: serverResult.message,
          };

          setLocationResult(result);
          setIsProcessing(false);

          if (serverResult.verified) {
            toast.success('Xác thực vị trí thành công!');
            setTimeout(() => {
              setCurrentStep('success');
            }, 1500);
          } else {
            toast.error(serverResult.message || 'Vị trí không hợp lệ. Vui lòng di chuyển lại gần phòng học.');
          }
        } catch (error: any) {
          setIsProcessing(false);
          toast.error('Lỗi kết nối server khi xác thực vị trí. Vui lòng thử lại.');
        }
      },
      (error) => {
        setIsProcessing(false);
        switch (error.code) {
          case error.PERMISSION_DENIED:
            toast.error('Bạn đã từ chối cấp quyền truy cập Vị trí. Vui lòng cho phép trên trình duyệt để điểm danh.');
            break;
          case error.POSITION_UNAVAILABLE:
            toast.error('Không thể lấy được thông tin Vị trí (Không có tín hiệu GPS).');
            break;
          case error.TIMEOUT:
            toast.error('Quá thời gian yêu cầu lấy Vị trí. Vui lòng thử lại.');
            break;
          default:
            toast.error('Đã xảy ra lỗi không xác định khi lấy Vị trí.');
            break;
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      }
    );
  }, []);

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
