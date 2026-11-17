'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import type { CheckinStep, CheckinResult } from '../_types';
import { acquireGps, GPS_TIMEOUT_MS } from '@/lib/gps';
import { apiClient } from '@/lib/api-client';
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

  const [submissionError, setSubmissionError] = useState<string | null>(null);
  const [currentStep, setCurrentStep] = useState<CheckinStep>('face');
  const [checkinResult, setCheckinResult] = useState<CheckinResult | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [subjectName, setSubjectName] = useState<string | undefined>(undefined);
  const [jobId, setJobId] = useState<string | null>(null);
  const [faceAttempts, setFaceAttempts] = useState(0);
  const [isReRegistrationMode, setIsReRegistrationMode] = useState(false);
  const [isGpsPermissionDenied, setIsGpsPermissionDenied] = useState(false);
  const isReRegistrationRef = useRef(false);

  // Lưu thông tin cấu hình session để biết validation nào được bật (GPS, Network, Face)
  const sessionConfigRef = useRef<TodaySession | null>(null);

  const gpsTaskRef = useRef<ReturnType<typeof acquireGps> | null>(null);
  const flowGenerationRef = useRef(0);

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
      if (
        result.status === 'absent' &&
        (result.failureReason === 'LOW_SIMILARITY' ||
          result.failureReason === 'FACE_RECOGNITION_BELOW_THRESHOLD' ||
          result.failureReason === 'FACE_NOT_MATCHED' ||
          result.failureReason?.includes('FACE') ||
          result.failureReason?.includes('SIMILARITY'))
      ) {
        setFaceAttempts((prev) => prev + 1);
      }
      isReRegistrationRef.current = false;
      setIsReRegistrationMode(false);
      setCheckinResult(result);
      setCurrentStep('result');
      setIsProcessing(false);
    },
    onTimeout: () => {
      console.warn(`[Checkin] ⏱️ Timeout waiting for Job ${jobId}`);
      isReRegistrationRef.current = false;
      setIsReRegistrationMode(false);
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

  const startSilentGps = useCallback((options?: { force?: boolean }) => {
    if (options?.force && gpsTaskRef.current) {
      gpsTaskRef.current.cancel();
      gpsTaskRef.current = null;
    }
    if (!gpsTaskRef.current) {
      const task = acquireGps(typeof navigator === 'undefined' ? undefined : navigator.geolocation);
      gpsTaskRef.current = task;
      task.promise.then((outcome) => {
        if (outcome && 'code' in outcome && outcome.code === 1) {
          console.warn('[Checkin] ⚠️ GPS permission denied (code === 1)');
          setIsGpsPermissionDenied(true);
        } else if (outcome && 'data' in outcome) {
          console.log('[Checkin] 📍 GPS acquired successfully:', outcome.data);
          setIsGpsPermissionDenied(false);
        }
      });
    }
    return gpsTaskRef.current.promise;
  }, []);

  useEffect(() => () => {
    flowGenerationRef.current += 1;
    gpsTaskRef.current?.cancel();
    gpsTaskRef.current = null;
    isReRegistrationRef.current = false;
  }, []);

  /**
   * Callback từ FaceVerifyStep sau khi capture xong.
   * Cơ chế chờ đủ cả 3 nguồn dữ liệu (Face, Network/IP, GPS) trước khi gửi API
   * để loại bỏ hoàn toàn race condition:
   *   1. Face: imageBase64 từ camera
   *   2. Network/IP: xác nhận kết nối mạng online
   *   3. GPS: nếu chưa có, chờ cùng deadline của lần lấy GPS đang chạy
   *
   * @param imageBase64 - base64 chuỗi ảnh khuôn mặt đã crop 1:1
   * @param capturedSubjectName - tên môn học (lấy từ session info để hiển thị kết quả)
   */
  const handleFaceCapture = useCallback(
    async (imageBase64: string, capturedSubjectName?: string) => {
      if (!sessionId) {
        setSubmissionError(t('sessionNotFound'));
        return;
      }

      setSubmissionError(null);
      const generation = flowGenerationRef.current;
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

      // Await the acquisition deadline; GPS failures are soft warnings evaluated by the server.
      const isGpsRequired = sessionConfigRef.current?.validations?.gpsEnabled ?? true;
      // Refresh a completed fix if the user spent a long time on the camera step.
      if (gpsTaskRef.current && Date.now() - gpsTaskRef.current.startedAt > GPS_TIMEOUT_MS) {
        gpsTaskRef.current.cancel();
        gpsTaskRef.current = null;
      }
      let gps: { latitude: number; longitude: number; accuracy?: number } | null = null;
      if (isGpsRequired) {
        const outcome = await startSilentGps();
        if (generation !== flowGenerationRef.current) return;
        if (outcome && 'data' in outcome) {
          gps = outcome.data;
        } else if (outcome && 'reason' in outcome) {
          if (outcome.reason === 'GPS_CANCELLED') return;
          if (outcome.code === 1) {
            setIsGpsPermissionDenied(true);
          }
          console.warn('[Checkin] ⚠️ GPS acquisition warning:', outcome.reason);
          // Không return fail sớm: vẫn cho phép gửi lên để server kiểm tra IP + Face.
        }
      }

      try {
        const isReReg = isReRegistrationRef.current || isReRegistrationMode;
        const res = await apiClient.post<{ jobId: string; status: string }>(
          '/attendance/check-in',
          {
            sessionId,
            imageBase64: cleanBase64,
            ...(gps ? { gpsLat: gps.latitude, gpsLng: gps.longitude } : {}),
            ...(isReReg ? { isReRegistration: true } : {}),
          },
        );

        const { jobId: newJobId } = res.data;
        console.log(`[Checkin] 📨 Job queued successfully! JobId=${newJobId}. Listening for result... (reRegistration=${isReReg})`);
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
          if (rawMessage.includes('INVALID_RE_REGISTRATION')) {
            setSubmissionError(t('checkinInline.invalidRegistration'));
            isReRegistrationRef.current = false;
            setIsReRegistrationMode(false);
            setCurrentStep('face');
            setIsProcessing(false);
            return;
          }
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

        setSubmissionError(t('checkinInline.submitError'));
        setCurrentStep('face');
        setIsProcessing(false);
      }
    },
    [sessionId, startSilentGps, t, isReRegistrationMode],
  );

  const handleRetry = useCallback(() => {
    flowGenerationRef.current += 1;
    gpsTaskRef.current?.cancel();
    gpsTaskRef.current = null;
    setIsGpsPermissionDenied(false);
    setJobId(null);
    setCheckinResult(null);
    setSubmissionError(null);
    setIsProcessing(false);
    isReRegistrationRef.current = false;
    setIsReRegistrationMode(false);
    setCurrentStep('face');
    // Khởi động lại GPS ngầm
    startSilentGps();
  }, [startSilentGps]);

  const handleStartReRegistration = useCallback(() => {
    flowGenerationRef.current += 1;
    gpsTaskRef.current?.cancel();
    gpsTaskRef.current = null;
    setIsGpsPermissionDenied(false);
    setJobId(null);
    setCheckinResult(null);
    setSubmissionError(null);
    setIsProcessing(false);
    isReRegistrationRef.current = true;
    setIsReRegistrationMode(true);
    setCurrentStep('face');
    // Khởi động lại GPS ngầm
    startSilentGps();
  }, [startSilentGps]);

  return {
    submissionError,
    currentStep,
    checkinResult,
    subjectName,
    isProcessing,
    faceAttempts,
    isReRegistrationMode,
    isGpsPermissionDenied,
    handleFaceCapture,
    handleRetry,
    handleStartReRegistration,
    startSilentGps,
  };
}
export { useCheckinResult } from './useCheckinResult';
