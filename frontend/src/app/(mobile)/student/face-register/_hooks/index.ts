'use client';

import { useState, useCallback } from 'react';
import { REGISTER_STEPS, CAPTURE_DELAY_MS } from '../_utils';
import toast from 'react-hot-toast';

/**
 * Hook quản lý state machine cho luồng đăng ký khuôn mặt.
 * Xử lý logic chụp ảnh 3 bước (thẳng/trái/phải) và trạng thái hoàn thành.
 */
export function useFaceRegister() {
  const [capturedSteps, setCapturedSteps] = useState<number[]>([]);
  const [isCapturing, setIsCapturing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isComplete = capturedSteps.length === REGISTER_STEPS.length;
  const activeStepIndex = Math.min(capturedSteps.length, REGISTER_STEPS.length - 1);
  const activeStep = REGISTER_STEPS[activeStepIndex];

  const handleCapture = useCallback(() => {
    if (isComplete || isCapturing) return;

    setIsCapturing(true);
    setError(null);

    // Giả lập delay chụp và upload ảnh
    setTimeout(() => {
      // 10% cơ hội xảy ra lỗi ngẫu nhiên (camera crash hoặc lỗi mạng khi upload)
      const shouldFail = Math.random() < 0.15;
      if (shouldFail) {
        const errorMsg = Math.random() < 0.5
          ? 'Lỗi camera: Thiết bị bị ngắt kết nối đột ngột.'
          : 'Lỗi tải lên: Không thể gửi tệp ảnh lên máy chủ.';
        
        setError(errorMsg);
        setIsCapturing(false);
        toast.error(errorMsg);
        return;
      }

      const stepId = REGISTER_STEPS[capturedSteps.length].id;
      const stepLabel = REGISTER_STEPS[capturedSteps.length].label;
      setCapturedSteps((prev) => [...prev, stepId]);
      setIsCapturing(false);
      toast.success(`Đã lưu ảnh góc ${stepLabel.toLowerCase()}`);
    }, CAPTURE_DELAY_MS);
  }, [isComplete, isCapturing, capturedSteps.length]);

  const handleReset = useCallback(() => {
    setCapturedSteps([]);
    setError(null);
  }, []);

  return {
    capturedSteps,
    isCapturing,
    isComplete,
    activeStep,
    error,
    handleCapture,
    handleReset,
    setError,
  };
}
