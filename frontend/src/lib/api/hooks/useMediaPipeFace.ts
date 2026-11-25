'use client';

import { useRef, useCallback, useEffect, useState } from 'react';
import {
  FaceDetector,
  FilesetResolver,
  BoundingBox,
  Detection,
} from '@mediapipe/tasks-vision';
import { useTranslations } from 'next-intl';
import { isFacingCamera } from '@/lib/utils/faceOrientation';

const WASM_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm';
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite';

const MIN_DETECTION_CONFIDENCE = 0.5;
const AUTO_CAPTURE_DURATION_MS = 1500; // 1.5 seconds

import { MIN_FACE_CROP_PADDING } from '@/lib/utils/imageCrop';

export type FaceStatus = 'good' | 'too_close' | 'too_far' | 'not_centered' | 'not_facing_camera' | 'none';

export interface FaceDetectionResult {
  faceDetected: boolean;
  confidence: number;
  status: FaceStatus;
  boundingBox?: BoundingBox;
}

const EMPTY_RESULT: FaceDetectionResult = {
  faceDetected: false,
  confidence: 0,
  status: 'none',
};

/**
 * Đánh giá vị trí & khoảng cách khuôn mặt trên khung hình video.
 *
 * Lưu ý quan trọng:
 * - BoundingBox của MediaPipe BlazeFace (short-range) chỉ bao quanh vùng mặt trong
 *   (từ chân mày đến cằm), nhỏ hơn ~1.35x so với toàn bộ phần đầu mà InsightFace SCRFD
 *   cần nhận diện ở Backend.
 * - Khi vùng cắt có đệm vượt quá cạnh ngắn của khung hình hoặc
 *   mép trên/dưới bị sát viền khi mặt lớn (faceRatio >= 0.40), cần báo 'too_close'
 *   để tránh trường hợp vượt qua Frontend nhưng bị Backend trả về NO_FACE_DETECTED.
 */
export function evaluateFacePosition(
  boundingBox: BoundingBox,
  videoW: number,
  videoH: number
): FaceStatus {
  if (!videoW || !videoH) return 'none';

  let { originX, originY, width, height } = boundingBox;
  if (width > 0 && width <= 1.0 && videoW > 10) {
    originX *= videoW;
    originY *= videoH;
    width *= videoW;
    height *= videoH;
  }

  const faceSize = Math.max(width, height);
  const minEdge = Math.min(videoW, videoH);
  const faceRatio = faceSize / minEdge;

  if (faceSize * (1 + MIN_FACE_CROP_PADDING) > minEdge) {
    return 'too_close';
  }
  if (faceRatio < 0.25) {
    return 'too_far';
  }

  // Kiểm tra tràn viền trán / cằm / hai bên má (đặc biệt phần trán nằm trên originY)
  const nearEdge =
    originY < videoH * 0.08 ||
    originY + height > videoH * 0.92 ||
    originX < videoW * 0.06 ||
    originX + width > videoW * 0.94;

  if (nearEdge) {
    return faceRatio >= 0.40 ? 'too_close' : 'not_centered';
  }

  const centerX = originX + width / 2;
  const centerY = originY + height / 2;

  if (
    centerX < videoW * 0.2 ||
    centerX > videoW * 0.8 ||
    centerY < videoH * 0.2 ||
    centerY > videoH * 0.8
  ) {
    return 'not_centered';
  }

  return 'good';
}

/**
 * Khi trong lớp học có nhiều người (sinh viên đang điểm danh ở tiền cảnh và bạn học
 * ngồi bàn sau lọt vào góc khung hình), ưu tiên chọn khuôn mặt có diện tích lớn nhất
 * trong số các detection đạt ngưỡng tin cậy thay vì chọn theo score đơn thuần.
 */
export function selectPrimaryDetection(detections: Detection[]): Detection {
  const confident = detections.filter(
    (d) => (d.categories?.[0]?.score ?? 0) >= MIN_DETECTION_CONFIDENCE && d.boundingBox
  );
  const candidates = confident.length > 0 ? confident : detections;
  return candidates.reduce((a, b) => {
    const areaA = (a.boundingBox?.width ?? 0) * (a.boundingBox?.height ?? 0);
    const areaB = (b.boundingBox?.width ?? 0) * (b.boundingBox?.height ?? 0);
    if (areaA !== areaB) {
      return areaA >= areaB ? a : b;
    }
    const confA = a.categories?.[0]?.score ?? 0;
    const confB = b.categories?.[0]?.score ?? 0;
    return confA >= confB ? a : b;
  });
}

export function useMediaPipeFace(
  onAutoCapture?: (boundingBox: BoundingBox) => void,
  autoCaptureEnabled: boolean = false
) {
  const t = useTranslations('Student');
  const detectorRef = useRef<FaceDetector | null>(null);
  const [isModelLoaded, setIsModelLoaded] = useState(false);
  const [modelError, setModelError] = useState<string | null>(null);
  const lastTimestampRef = useRef<number>(-1);
  const [modelProgress, setModelProgress] = useState(0);

  // Auto-capture state tracking
  const continuousFaceStartRef = useRef<number | null>(null);
  const autoCaptureFiredRef = useRef<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    const progressInterval = setInterval(() => {
      if (!cancelled) {
        setModelProgress(prev => (prev < 90 ? prev + Math.floor(Math.random() * 15) + 5 : 90));
      }
    }, 300);

    async function initDetector() {
      try {
        const vision = await FilesetResolver.forVisionTasks(WASM_CDN);
        if (cancelled) return;

        const detector = await FaceDetector.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: MODEL_URL,
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          minDetectionConfidence: MIN_DETECTION_CONFIDENCE,
        });

        if (cancelled) {
          detector.close();
          return;
        }

        detectorRef.current = detector;
        clearInterval(progressInterval);
        setModelProgress(100);
        setIsModelLoaded(true);
        console.log('[MediaPipe] FaceDetector initialized successfully');
      } catch (err) {
        if (!cancelled) {
          clearInterval(progressInterval);
          const message = err instanceof Error ? err.message : t("faceModelErr");
          console.error('[MediaPipe] Init error:', err);
          setModelError(message);
        }
      }
    }

    initDetector();

    return () => {
      cancelled = true;
      clearInterval(progressInterval);
      if (detectorRef.current) {
        detectorRef.current.close();
        detectorRef.current = null;
      }
    };
  }, [t]);

  // Reset auto capture state when enabling/disabling
  useEffect(() => {
    if (!autoCaptureEnabled) {
      continuousFaceStartRef.current = null;
      autoCaptureFiredRef.current = false;
    }
  }, [autoCaptureEnabled]);

  const detectFace = useCallback(
    (video: HTMLVideoElement): FaceDetectionResult => {
      if (!detectorRef.current || video.readyState < 2) {
        continuousFaceStartRef.current = null;
        return EMPTY_RESULT;
      }

      const now = performance.now();
      if (now <= lastTimestampRef.current) {
        return EMPTY_RESULT;
      }
      lastTimestampRef.current = now;

      try {
        const result = detectorRef.current.detectForVideo(video, now);
        const detections = result.detections;

        if (detections.length === 0) {
          continuousFaceStartRef.current = null;
          autoCaptureFiredRef.current = false;
          return EMPTY_RESULT;
        }

        const best = selectPrimaryDetection(detections);

        const confidence = best.categories?.[0]?.score ?? 0;
        const boundingBox = best.boundingBox;
        let status: FaceStatus = 'none';

        if (confidence >= MIN_DETECTION_CONFIDENCE && boundingBox) {
          status = evaluateFacePosition(boundingBox, video.videoWidth, video.videoHeight);
          if (status === 'good' && !isFacingCamera((best.keypoints ?? []).map(p => ({
            x: p.x * video.videoWidth,
            y: p.y * video.videoHeight,
          })))) {
            status = 'not_facing_camera';
          }

          // Auto-capture logic: only capture if status is 'good'
          if (autoCaptureEnabled && onAutoCapture && !autoCaptureFiredRef.current && status === 'good') {
            if (continuousFaceStartRef.current === null) {
              continuousFaceStartRef.current = now;
            } else {
              const elapsed = now - continuousFaceStartRef.current;
              if (elapsed >= AUTO_CAPTURE_DURATION_MS) {
                autoCaptureFiredRef.current = true;
                onAutoCapture(boundingBox);
              }
            }
          } else if (status !== 'good') {
             // Reset timer if face is no longer in a good position
             continuousFaceStartRef.current = null;
          }
        } else {
          continuousFaceStartRef.current = null;
          autoCaptureFiredRef.current = false;
        }

        return {
          faceDetected: true,
          confidence,
          status,
          boundingBox,
        };
      } catch (err) {
        console.warn('[MediaPipe] Detection error:', err);
        continuousFaceStartRef.current = null;
        return EMPTY_RESULT;
      }
    },
    [autoCaptureEnabled, onAutoCapture]
  );

  return { detectFace, isModelLoaded, modelError, modelProgress };
}
