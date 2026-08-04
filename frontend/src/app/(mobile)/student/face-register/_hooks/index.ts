'use client';

import { useState, useCallback } from 'react';
import { REGISTER_STEPS } from '../_utils';
import toast from 'react-hot-toast';

/**
 * Hook quản lý state machine cho luồng đăng ký khuôn mặt.
 * Xử lý logic chụp ảnh 3 bước (thẳng/trái/phải) và gửi về api/upload-temp.
 */
export function useFaceRegister() {
  const [capturedSteps, setCapturedSteps] = useState<number[]>([]);
  const [capturedImages, setCapturedImages] = useState<Record<number, string>>({});
  const [capturedPreviews, setCapturedPreviews] = useState<Record<number, string>>({});
  const [isCapturing, setIsCapturing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isComplete = capturedSteps.length === REGISTER_STEPS.length;
  const activeStepIndex = Math.min(capturedSteps.length, REGISTER_STEPS.length - 1);
  const activeStep = REGISTER_STEPS[activeStepIndex];

  const handleCapture = useCallback(async (imageSrc: string | null) => {
    if (isComplete || isCapturing) return;
    if (!imageSrc) {
      const errorMsg = 'Không lấy được dữ liệu ảnh từ Camera.';
      setError(errorMsg);
      toast.error(errorMsg);
      return;
    }

    setIsCapturing(true);
    setError(null);

    try {
      const step = REGISTER_STEPS[capturedSteps.length];
      const stepId = step.id;
      const stepLabel = step.label;

      const response = await fetch('/api/upload-temp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ imageBase64: imageSrc }),
      });

      if (!response.ok) {
        throw new Error('Không thể tải ảnh lên máy chủ. Vui lòng thử lại.');
      }

      const data = await response.json();
      if (data.error) {
        throw new Error(data.error.message || 'Lỗi tải ảnh.');
      }

      setCapturedPreviews((prev) => ({ ...prev, [stepId]: imageSrc }));
      setCapturedImages((prev) => ({ ...prev, [stepId]: data.filepath }));
      setCapturedSteps((prev) => [...prev, stepId]);
      toast.success(`Đã lưu ảnh góc ${stepLabel.toLowerCase()}`);
    } catch (err: unknown) {
      const errorMsg = (err as Error).message || 'Lỗi kết nối mạng hoặc lỗi máy ảnh.';
      setError(errorMsg);
      toast.error(errorMsg);
    } finally {
      setIsCapturing(false);
    }
  }, [isComplete, isCapturing, capturedSteps.length]);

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
    setError,
  };
}
