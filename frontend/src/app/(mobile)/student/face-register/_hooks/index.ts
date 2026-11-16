'use client';

import { useState, useCallback } from 'react';
import { REGISTER_STEPS } from '../_utils';
import { useTranslations } from 'next-intl';
import toast from 'react-hot-toast';
import { useRegisterFace } from '@/lib/api/hooks/attendance';

// Helper to convert base64 dataURL to Blob
function dataURLtoBlob(dataurl: string): Blob {
  const arr = dataurl.split(',');
  const mime = arr[0].match(/:(.*?);/)?.[1] || 'image/jpeg';
  const bstr = atob(arr[1]);
  let n = bstr.length;
  const u8arr = new Uint8Array(n);
  while (n--) {
    u8arr[n] = bstr.charCodeAt(n);
  }
  return new Blob([u8arr], { type: mime });
}

/**
 * Hook quản lý state machine cho luồng đăng ký khuôn mặt.
 * Xử lý logic chụp ảnh và gửi trực tiếp về Backend thông qua useRegisterFace.
 */
export function useFaceRegister() {
  const t = useTranslations('Student');
  const [capturedSteps, setCapturedSteps] = useState<number[]>([]);
  const [capturedImages, setCapturedImages] = useState<Record<number, string>>({});
  const [capturedPreviews, setCapturedPreviews] = useState<Record<number, string>>({});
  const [error, setError] = useState<string | null>(null);

  const { mutateAsync: registerFace, isPending: isCapturing } = useRegisterFace();

  const isComplete = capturedSteps.length === REGISTER_STEPS.length;
  const activeStepIndex = Math.min(capturedSteps.length, REGISTER_STEPS.length - 1);
  const activeStep = REGISTER_STEPS[activeStepIndex];

  const handleCapture = useCallback(async (imageSrc: string | null) => {
    if (isComplete || isCapturing) return;
    if (!imageSrc) {
      const errorMsg = t('cameraDataError');
      setError(errorMsg);
      toast.error(errorMsg);
      return;
    }

    setError(null);

    try {
      const step = REGISTER_STEPS[capturedSteps.length];
      const stepId = step.id;
      const stepLabel = step.label;

      const blob = dataURLtoBlob(imageSrc);
      const file = new File([blob], 'face.jpg', { type: 'image/jpeg' });

      // Gọi API đăng ký khuôn mặt
      await registerFace(file);

      setCapturedPreviews((prev) => ({ ...prev, [stepId]: imageSrc }));
      setCapturedImages((prev) => ({ ...prev, [stepId]: 'success' }));
      setCapturedSteps((prev) => [...prev, stepId]);
      toast.success(t('registerAngleSuccess', { step: stepLabel.toLowerCase() }));
    } catch (err: any) {
      // Backend error code có thể là LIVENESS_FAILED, MULTIPLE_FACES, MASK_DETECTED v.v.
      const errorCode = err?.code || err?.errorCode;
      const errorMsg = err?.message || t('cameraNetworkError');
      let displayMsg = errorMsg;
      if (errorCode === 'FACE_NOT_FRONTAL') {
        displayMsg = t('faceLookStraight');
      } else if (errorCode === 'LIVENESS_FAILED') {
        displayMsg = t('livenessCheckFailed');
      } else if (errorCode === 'NO_FACE_DETECTED') {
        displayMsg = t('faceNotFound');
      } else if (errorCode === 'MULTIPLE_FACES_DETECTED') {
        displayMsg = t('multipleFacesInPhoto');
      } else if (errorCode === 'MASK_DETECTED') {
        displayMsg = t('maskDetected');
      } else if (errorCode === 'SUNGLASSES_DETECTED') {
        displayMsg = t('sunglassesDetected');
      } else if (
        errorCode === 'TOO_MANY_REQUESTS' ||
        err?.status === 429 ||
        err?.statusCode === 429
      ) {
        displayMsg = t('tooManyRequests');
      }
      setError(displayMsg);
      toast.error(displayMsg);
    }
  }, [isComplete, isCapturing, capturedSteps.length, registerFace, t]);

  const handleRetry = useCallback(() => {
    setError(null);
  }, []);

  const handleReset = useCallback(() => {
    setCapturedSteps([]);
    setCapturedImages({});
    setCapturedPreviews({});
    setError(null);
  }, []);

  return {
    capturedSteps,
    capturedImages,
    capturedPreviews,
    isCapturing,
    isComplete,
    activeStep,
    error,
    handleCapture,
    handleReset,
    handleRetry,
    setError,
  };
}
