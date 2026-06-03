'use client';

import { useState, useCallback } from 'react';
import type { CheckinStep, FaceResult, LocationResult } from '../_types';
import { simulateFaceVerify, CLASSROOM_COORDS, MAX_DISTANCE_METERS } from '../_utils';
import { getDistance } from 'geolib';
import toast from 'react-hot-toast';

export function useCheckin() {
  const [currentStep, setCurrentStep] = useState<CheckinStep>('face');
  const [faceResult, setFaceResult] = useState<FaceResult | null>(null);
  const [locationResult, setLocationResult] = useState<LocationResult | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleFaceVerify = useCallback(async () => {
    setIsProcessing(true);
    try {
      const result = await simulateFaceVerify();
      setFaceResult(result);
      if (result.verified) {
        // Small delay before advancing to let the user see the success state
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

  const handleLocationVerify = useCallback(() => {
    setIsProcessing(true);
    setLocationResult(null);

    if (!('geolocation' in navigator)) {
      toast.error('Trình duyệt của bạn không hỗ trợ lấy vị trí GPS.');
      setIsProcessing(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude, accuracy } = position.coords;
        
        // Calculate distance in meters
        const distance = getDistance(
          { latitude, longitude },
          CLASSROOM_COORDS
        );

        const withinRange = distance <= MAX_DISTANCE_METERS;

        const result: LocationResult = {
          verified: withinRange,
          latitude,
          longitude,
          accuracy: Math.round(accuracy),
          address: 'Vị trí GPS hiện tại (Đang ẩn bản đồ)',
          distance,
          withinRange,
        };

        setLocationResult(result);
        setIsProcessing(false);

        if (withinRange) {
          toast.success('Xác thực vị trí thành công!');
          setTimeout(() => {
            setCurrentStep('success');
          }, 1500);
        } else {
          toast.error(`Vị trí của bạn đang cách phòng học ${distance}m (cho phép tối đa ${MAX_DISTANCE_METERS}m). Vui lòng di chuyển lại gần phòng học hơn.`);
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
