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

  // Lưu thông tin cấu hình session để biết validation nào được bật (GPS, Network, Face)
  const sessionConfigRef = useRef<TodaySession | null>(null);

  // GPS được thu thập ngầm và đồng bộ hóa qua Promise để tránh race condition
  const gpsRef = useRef<GpsData | null>(null);
  const gpsPromiseRef = useRef<Promise<GpsData | null> | null>(null);
  const gpsWatchIdRef = useRef<number | null>(null);

  // ── Guard: Kiểm tra MANUAL-lock & cache session config ngay khi trang load ──
  useEffect(() => {
    if (!sessionId) return;
    apiClient
      .get<TodaySession[]>('/attendance/sessions/today')
      .then((res) => {
        const session = res.data.find((s) => s.sessionId === sessionId);
        if (session) {
          sessionConfigRef.current = session;
          if (session.subjectName && !subjectName) {
            setSubjectName(session.subjectName);
          }
        }
        if (session?.isLockedByManual) {
          console.warn('[Checkin] 🔒 Page-load guard: session is MANUAL-locked. Showing locked screen.');
          setCheckinResult({
            status: 'locked',
            failureReason: 'LOCKED_BY_MANUAL',
            subjectName: session.subjectName,
            checkedInAt: new Date().toISOString(),
          });
          setCurrentStep('result');
          return;
        }
        if (session?.attendanceStatus === 'present' || session?.attendanceStatus === 'late') {
          console.log('[Checkin] ✅ Page-load guard: student is already checked in. Showing success result.');
          setCheckinResult({
            status: session.attendanceStatus === 'late' ? 'late' : 'present',
            subjectName: session.subjectName,
            checkedInAt: session.checkedInAt || new Date().toISOString(),
          });
          setCurrentStep('result');
          return;
        }
        if (session?.startTime) {
          const earlyBuffer = session.timeWindows?.earlyBufferMinutes ?? 10;
          const maxLate = session.timeWindows?.maxLateMinutes ?? 30;

          const [sh, sm] = session.startTime.split(':').map(Number);
          const startMinutes = sh * 60 + sm;
          const now = new Date();
          const currentMinutes = now.getHours() * 60 + now.getMinutes();
          const diff = currentMinutes - startMinutes;

          if (diff > maxLate) {
            console.warn(`[Checkin] ⏱️ Page-load guard: session check-in expired (+${maxLate}m). Showing expired screen.`);
            setCheckinResult({
              status: 'failed',
              failureReason: 'CHECKIN_EXPIRED',
              subjectName: session.subjectName,
              checkedInAt: new Date().toISOString(),
            });
            setCurrentStep('result');
            return;
          }

          if (diff < -earlyBuffer) {
            console.warn(`[Checkin] ⏱️ Page-load guard: session check-in not started (-${earlyBuffer}m). Showing not started screen.`);
            setCheckinResult({
              status: 'failed',
              failureReason: 'SESSION_NOT_STARTED',
              subjectName: session.subjectName,
              checkedInAt: new Date().toISOString(),
            });
            setCurrentStep('result');
            return;
          }
        }
      })
      .catch(() => {
        // Nếu fetch thất bại, để luồng bình thường — backend sẽ chặn ở POST
      });
  }, [sessionId, subjectName]);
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
   * Bắt đầu thu thập GPS ngầm — gọi ngay khi camera mở / trang load.
   * Kết hợp watchPosition và getCurrentPosition để:
   * 1. Nhận toạ độ nhanh nhất có thể (tận dụng cache nếu có trong 10s).
   * 2. Liên tục tinh chỉnh độ chính xác (accuracy).
   * 3. Trả về Promise để luồng FaceCapture có thể `await` nếu khuôn mặt quét quá nhanh.
   */
  const startSilentGps = useCallback(() => {
    if (gpsPromiseRef.current) return gpsPromiseRef.current;

    if (typeof window === 'undefined' || !('geolocation' in navigator)) {
      console.warn('[Checkin GPS] Geolocation is not supported by this browser.');
      gpsPromiseRef.current = Promise.resolve(null);
      return gpsPromiseRef.current;
    }

    gpsPromiseRef.current = new Promise<GpsData | null>((resolve) => {
      let isResolved = false;

      const handleSuccess = (pos: GeolocationPosition) => {
        const data: GpsData = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        };
        // Cảnh báo nếu độ lệch lớn (chứng tỏ thiết bị đang ở chế độ Approximate location)
        if (pos.coords.accuracy > 80) {
          console.warn(`[Checkin GPS] ⚠️ Coarse location detected (accuracy ±${Math.round(pos.coords.accuracy)}m). Ensure Precise Location is ON.`);
        }
        // Ưu tiên lưu vị trí có độ chính xác cao hơn (số mét nhỏ hơn)
        if (!gpsRef.current || pos.coords.accuracy <= gpsRef.current.accuracy) {
          gpsRef.current = data;
        }
        console.log('[Checkin GPS] 📍 High Accuracy GPS acquired / refined:', data);
        if (!isResolved) {
          isResolved = true;
          resolve(data);
        }
      };

      const handleError = (err: GeolocationPositionError) => {
        console.warn('[Checkin GPS] ⚠️ Precise GPS acquisition error/timeout:', err.message);
        if (!isResolved) {
          isResolved = true;
          resolve(null);
        }
      };

      // 1. Chạy watchPosition để giữ GPS receiver hoạt động và liên tục cải thiện accuracy
      try {
        if (gpsWatchIdRef.current === null) {
          gpsWatchIdRef.current = navigator.geolocation.watchPosition(
            handleSuccess,
            (err) => console.warn('[Checkin GPS] watchPosition warning:', err.message),
            { enableHighAccuracy: true, maximumAge: 0, timeout: 15_000 },
          );
        }
      } catch (e) {
        console.warn('[Checkin GPS] Failed to start watchPosition:', e);
      }

      // 2. Chạy getCurrentPosition với Precise Location (enableHighAccuracy: true, không dùng cache cũ)
      navigator.geolocation.getCurrentPosition(
        handleSuccess,
        handleError,
        { enableHighAccuracy: true, maximumAge: 0, timeout: 12_000 },
      );
    });

    return gpsPromiseRef.current;
  }, []);

  // Dọn dẹp GPS watcher khi hook unmount
  useEffect(() => {
    return () => {
      if (gpsWatchIdRef.current !== null && typeof window !== 'undefined' && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(gpsWatchIdRef.current);
        gpsWatchIdRef.current = null;
      }
    };
  }, []);

  /**
   * Callback từ FaceVerifyStep sau khi capture xong.
   * Cơ chế chờ đủ cả 3 nguồn dữ liệu (Face, Network/IP, GPS) trước khi gửi API
   * để loại bỏ hoàn toàn race condition:
   *   1. Face: imageBase64 từ camera
   *   2. Network/IP: xác nhận kết nối mạng online
   *   3. GPS: nếu chưa có, chờ tối đa 8s cho GPS kịp fix tọa độ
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
      // Chuyển sang bước submitting ngay lập tức để người dùng thấy giao diện đang kiểm tra
      setCurrentStep('submitting');

      // ── Dữ liệu 1: Khuôn mặt (Face) ──
      const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');

      // ── Dữ liệu 2: Trạng thái Mạng / IP ──
      // Nếu thiết bị đang mất mạng hoặc đổi Wi-Fi, chờ tối đa 5s
      if (typeof navigator !== 'undefined' && !navigator.onLine && typeof window !== 'undefined') {
        console.warn('[Checkin] ⚠️ Network offline, waiting up to 5s for reconnection...');
        await new Promise<void>((resolve) => {
          const timeout = setTimeout(resolve, 5000);
          const onOnline = () => {
            clearTimeout(timeout);
            window.removeEventListener('online', onOnline);
            resolve();
          };
          window.addEventListener('online', onOnline);
        });
      }

      // ── Dữ liệu 3: Vị trí GPS (Chống race condition quét mặt quá nhanh) ──
      let gps = gpsRef.current;
      const isGpsRequired = sessionConfigRef.current?.validations?.gpsEnabled ?? true;

      if (!gps && isGpsRequired) {
        console.log('[Checkin] ⏳ Face captured before GPS fix. Awaiting GPS coordinates (up to 8s)...');
        const gpsPromise = gpsPromiseRef.current || startSilentGps();
        try {
          gps = await Promise.race([
            gpsPromise,
            new Promise<null>((resolve) => setTimeout(() => resolve(null), 8000)),
          ]);
        } catch {
          gps = null;
        }
      }

      console.log('[Checkin] 🚀 Submitting check-in payload with all 3 validated signals:', {
        sessionId,
        subject: capturedSubjectName,
        imageBase64Length: cleanBase64.length,
        imageSizeEstimateKb: Math.round((cleanBase64.length * 0.75) / 1024),
        gps: gps
          ? { lat: gps.latitude, lng: gps.longitude, accuracy: gps.accuracy }
          : 'NOT_AVAILABLE',
        isGpsRequired,
        networkOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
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
      } catch (err: unknown) {
        console.error('[Checkin] ❌ Submission failed:', err);

        // 409 = Giảng viên đã khóa bản ghi hoặc đã điểm danh trước đó
        const errorObj = err as { response?: { status?: number; data?: { message?: string } }; status?: number; message?: string };
        const status = errorObj?.response?.status ?? errorObj?.status;
        const rawMessage = errorObj?.response?.data?.message ?? errorObj?.message ?? '';

        if (status === 409) {
          if (rawMessage.includes('ALREADY_CHECKED_IN')) {
            console.log('[Checkin] ✅ Already checked in, transitioning to success result.');
            setCheckinResult({
              status: 'present',
              subjectName: capturedSubjectName,
              checkedInAt: new Date().toISOString(),
            });
            setCurrentStep('result');
            setIsProcessing(false);
            return;
          }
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

        if (status === 400) {
          if (rawMessage.includes('CHECKIN_EXPIRED')) {
            setCheckinResult({
              status: 'failed',
              failureReason: 'CHECKIN_EXPIRED',
              subjectName: capturedSubjectName,
              checkedInAt: new Date().toISOString(),
            });
            setCurrentStep('result');
            setIsProcessing(false);
            return;
          }
          if (rawMessage.includes('SESSION_NOT_STARTED')) {
            setCheckinResult({
              status: 'failed',
              failureReason: 'SESSION_NOT_STARTED',
              subjectName: capturedSubjectName,
              checkedInAt: new Date().toISOString(),
            });
            setCurrentStep('result');
            setIsProcessing(false);
            return;
          }
          if (rawMessage.includes('SESSION_CANCELLED')) {
            setCheckinResult({
              status: 'failed',
              failureReason: 'SESSION_CANCELLED',
              subjectName: capturedSubjectName,
              checkedInAt: new Date().toISOString(),
            });
            setCurrentStep('result');
            setIsProcessing(false);
            return;
          }
          if (rawMessage.includes('SESSION_COMPLETED')) {
            setCheckinResult({
              status: 'failed',
              failureReason: 'SESSION_COMPLETED',
              subjectName: capturedSubjectName,
              checkedInAt: new Date().toISOString(),
            });
            setCurrentStep('result');
            setIsProcessing(false);
            return;
          }
        }

        const msg = errorObj?.message ?? t('submitError');
        toast.error(msg);
        setCurrentStep('face');
        setIsProcessing(false);
      }
    },
    [sessionId, startSilentGps, t],
  );

  const handleRetry = useCallback(() => {
    if (gpsWatchIdRef.current !== null && typeof window !== 'undefined' && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(gpsWatchIdRef.current);
      gpsWatchIdRef.current = null;
    }
    gpsRef.current = null;
    gpsPromiseRef.current = null;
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
