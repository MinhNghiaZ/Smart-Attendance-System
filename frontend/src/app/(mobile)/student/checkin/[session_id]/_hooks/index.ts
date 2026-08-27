'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import type { CheckinStep, CheckinResult, GpsData } from '../_types';
import { apiClient } from '@/lib/api-client';
import toast from 'react-hot-toast';
import { useTranslations } from 'next-intl';
import { useParams } from 'next/navigation';
import { useCheckinResult } from './useCheckinResult';
import type { TodaySession } from '@/app/(mobile)/student/dashboard/_types';

/**
 * Hook quản lý luồng điểm danh gộp 1 lần:
 *   Bước 1 (Camera) → thu imageBase64 + GPS ngầm
 *   → POST /attendance/check-in
 *   → SSE GET /attendance/jobs/:jobId/events (fallback: polling status) qua useCheckinResult
 *   → Hiển thị kết quả tổng (present / absent / failed)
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
  const [jobId, setJobId] = useState<string | null>(null);

  // GPS được thu thập song song trong khi camera mở
  const gpsRef = useRef<GpsData | null>(null);
  const gpsRequestedRef = useRef(false);

  // ── Guard: Kiểm tra MANUAL-lock ngay khi trang load, trước khi mở camera ──
  useEffect(() => {
    if (!sessionId) return;
    apiClient
      .get<TodaySession[]>('/attendance/sessions/today')
      .then((res) => {
        const session = res.data.find((s) => s.sessionId === sessionId);
        if (session?.isLockedByManual) {
          console.warn('[Checkin] 🔒 Page-load guard: session is MANUAL-locked. Showing locked screen.');
          setCheckinResult({
            status: 'locked',
            failureReason: 'LOCKED_BY_MANUAL',
            subjectName: session.subjectName,
            checkedInAt: new Date().toISOString(),
          });
          setCurrentStep('result');
        }
      })
      .catch(() => {
        // Nếu fetch thất bại, để luồng bình thường — backend sẽ chặn ở POST
      });
  }, [sessionId]);
  // ─────────────────────────────────────────────────────────────────────────

  // Lắng nghe kết quả Job qua SSE realtime + Polling fallback
  useCheckinResult({
    jobId,
    subjectName,
    enabled: jobId !== null,
    onResult: (result) => {
      console.log(`[Checkin] 🏁 Check-in result received for Job ${jobId}:`, result);
      setCheckinResult(result);
      setCurrentStep('result');
      setIsProcessing(false);
    },
    onTimeout: () => {
      console.warn(`[Checkin] ⏱️ Timeout waiting for Job ${jobId}`);
      setCheckinResult({
        status: 'failed',
        failureReason: 'TIMEOUT',
        subjectName,
        checkedInAt: new Date().toISOString(),
      });
      setCurrentStep('result');
      setIsProcessing(false);
    },
  });

  /**
   * Bắt đầu thu thập GPS ngầm — gọi ngay khi camera mở.
   * Kết quả lưu vào gpsRef, không hiển thị ra UI.
   */
  const startSilentGps = useCallback(() => {
    if (gpsRequestedRef.current) return;
    gpsRequestedRef.current = true;

    if (!('geolocation' in navigator)) {
      console.warn('[Checkin GPS] Geolocation is not supported by this browser.');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        gpsRef.current = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        };
        console.log('[Checkin GPS] 📍 GPS acquired:', gpsRef.current);
      },
      (err) => {
        console.warn('[Checkin GPS] ⚠️ GPS acquisition failed:', err.message);
        // GPS thất bại → để null, server sẽ xử lý nếu gpsValidationEnabled = false
        gpsRef.current = null;
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 },
    );
  }, []);

  /**
   * Callback từ FaceVerifyStep sau khi capture xong.
   * Nhận imageBase64, gộp với GPS đã thu thập, submit lên server.
   *
   * @param imageBase64 - base64 chuỗi ảnh khuôn mặt đã crop 1:1
   * @param capturedSubjectName - tên môn học (lấy từ session info để hiển thị kết quả)
   */
  const handleFaceCapture = useCallback(
    async (imageBase64: string, capturedSubjectName?: string) => {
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

      console.log('[Checkin] 🚀 Submitting check-in payload:', {
        sessionId,
        subject: capturedSubjectName,
        imageBase64Length: cleanBase64.length,
        imageSizeEstimateKb: Math.round((cleanBase64.length * 0.75) / 1024),
        gps: gps
          ? { lat: gps.latitude, lng: gps.longitude, accuracy: gps.accuracy }
          : 'NOT_AVAILABLE',
      });

      try {
        const res = await apiClient.post<{ jobId: string; status: string }>(
          '/attendance/check-in',
          {
            sessionId,
            imageBase64: cleanBase64,
            ...(gps ? { gpsLat: gps.latitude, gpsLng: gps.longitude } : {}),
          },
        );

        const { jobId: newJobId } = res.data;
        console.log(`[Checkin] 📨 Job queued successfully! JobId=${newJobId}. Listening for result...`);
        setJobId(newJobId);
      } catch (err: any) {
        console.error('[Checkin] ❌ Submission failed:', err);

        // 409 = Giảng viên đã khóa bản ghi → hiển thị màn hình "Kết quả bị từ chối"
        const status = err?.response?.status ?? err?.status;
        if (status === 409) {
          console.warn('[Checkin] 🔒 Attendance MANUAL-locked by lecturer/admin.');
          setCheckinResult({
            status: 'locked',
            failureReason: 'LOCKED_BY_MANUAL',
            subjectName: capturedSubjectName,
            checkedInAt: new Date().toISOString(),
          });
          setCurrentStep('result');
          setIsProcessing(false);
          return;
        }

        const msg = err?.message ?? t('submitError');
        toast.error(msg);
        setCurrentStep('face');
        setIsProcessing(false);
      }

    },
    [sessionId, t],
  );

  const handleRetry = useCallback(() => {
    gpsRef.current = null;
    gpsRequestedRef.current = false;
    setJobId(null);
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
export { useCheckinResult } from './useCheckinResult';
