'use client';

import { useState, useCallback, useRef } from 'react';
import type { CheckinStep, CheckinResult, GpsData } from '../_types';
import { apiClient } from '@/lib/api-client';
import toast from 'react-hot-toast';
import { useTranslations } from 'next-intl';
import { useParams } from 'next/navigation';

const POLL_INTERVAL_MS = 1500;
const POLL_TIMEOUT_MS  = 45_000; // 45s tối đa chờ worker

/**
 * Hook quản lý luồng điểm danh gộp 1 lần:
 *   Bước 1 (Camera) → thu imageBase64 + GPS ngầm
 *   → POST /attendance/check-in
 *   → Polling GET /attendance/jobs/:jobId/status
 *   → Hiển thị kết quả tổng (present / absent)
 *
 * ⚠️ SECURITY: GPS raw coordinates gửi server, server tự validate.
 * Client không tính khoảng cách hay biết tọa độ phòng.
 */
export function useCheckin() {
  const t = useTranslations('Student');
  const params = useParams<{ session_id: string }>();
  const sessionId = params?.session_id ?? '';

  const [currentStep, setCurrentStep] = useState<CheckinStep>('face');
  const [checkinResult, setCheckinResult] = useState<CheckinResult | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [subjectName, setSubjectName] = useState<string | undefined>(undefined);

  // GPS được thu thập song song trong khi camera mở
  const gpsRef = useRef<GpsData | null>(null);
  const gpsRequestedRef = useRef(false);
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollStartRef = useRef<number>(0);

  /**
   * Bắt đầu thu thập GPS ngầm — gọi ngay khi camera mở.
   * Kết quả lưu vào gpsRef, không hiển thị ra UI.
   */
  const startSilentGps = useCallback(() => {
    if (gpsRequestedRef.current) return;
    gpsRequestedRef.current = true;

    if (!('geolocation' in navigator)) return;

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        gpsRef.current = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        };
      },
      () => {
        // GPS thất bại → để null, server sẽ xử lý nếu gpsValidationEnabled = false
        gpsRef.current = null;
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 },
    );
  }, []);

  /**
   * Polling: gọi GET /attendance/jobs/:jobId/status mỗi 1.5s.
   * Dừng khi nhận được kết quả hoặc timeout.
   */
  const startPolling = useCallback((jobId: string, subject?: string) => {
    pollStartRef.current = Date.now();

    const poll = async () => {
      if (Date.now() - pollStartRef.current > POLL_TIMEOUT_MS) {
        setCheckinResult({ status: 'failed', failureReason: 'TIMEOUT', subjectName: subject });
        setCurrentStep('result');
        setIsProcessing(false);
        return;
      }

      try {
        const res = await apiClient.get<{
          jobId: string;
          status: 'processing' | 'present' | 'absent' | 'failed';
          failureReason?: string;
          attendanceId?: string;
        }>(`/attendance/jobs/${encodeURIComponent(jobId)}/status`);

        const data = res.data;

        if (data.status === 'processing') {
          // Chưa xong → poll tiếp
          pollTimerRef.current = setTimeout(poll, POLL_INTERVAL_MS);
          return;
        }

        // Có kết quả
        setCheckinResult({
          status: data.status,
          failureReason: data.failureReason,
          attendanceId: data.attendanceId,
          subjectName: subject,
          checkedInAt: new Date().toISOString(),
        });
        setCurrentStep('result');
        setIsProcessing(false);
      } catch {
        // Network error khi polling → thử lại
        pollTimerRef.current = setTimeout(poll, POLL_INTERVAL_MS);
      }
    };

    pollTimerRef.current = setTimeout(poll, POLL_INTERVAL_MS);
  }, []);

  /**
   * Callback từ FaceVerifyStep sau khi capture xong.
   * Nhận imageBase64, gộp với GPS đã thu thập, submit lên server.
   *
   * @param imageBase64 - base64 chuỗi ảnh khuôn mặt đã crop 1:1
   * @param capturedSubjectName - tên môn học (lấy từ session info để hiển thị kết quả)
   */
  const handleFaceCapture = useCallback(async (imageBase64: string, capturedSubjectName?: string) => {
    if (!sessionId) {
      toast.error(t('sessionNotFound'));
      return;
    }

    setIsProcessing(true);
    setSubjectName(capturedSubjectName);
    setCurrentStep('submitting');

    // Strip data URL prefix nếu có (backend nhận raw base64)
    const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');

    const gps = gpsRef.current;

    try {
      const res = await apiClient.post<{ jobId: string; status: string }>(
        '/attendance/check-in',
        {
          sessionId,
          imageBase64: cleanBase64,
          ...(gps ? { gpsLat: gps.latitude, gpsLng: gps.longitude } : {}),
        },
      );

      const { jobId } = res.data;
      startPolling(jobId, capturedSubjectName);
    } catch (err: any) {
      const msg = err?.message ?? t('submitError');
      toast.error(msg);
      setCurrentStep('face');
      setIsProcessing(false);
    }
  }, [sessionId, t, startPolling]);

  const handleRetry = useCallback(() => {
    if (pollTimerRef.current) clearTimeout(pollTimerRef.current);
    gpsRef.current = null;
    gpsRequestedRef.current = false;
    setCheckinResult(null);
    setIsProcessing(false);
    setCurrentStep('face');
    // Khởi động lại GPS ngầm
    startSilentGps();
  }, [startSilentGps]);

  return {
    currentStep,
    checkinResult,
    subjectName,
    isProcessing,
    handleFaceCapture,
    handleRetry,
    startSilentGps,
  };
}
