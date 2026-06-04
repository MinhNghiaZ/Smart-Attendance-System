'use client';

import { useRef, useCallback, useEffect, useState } from 'react';
import {
  FaceDetector,
  FilesetResolver,
} from '@mediapipe/tasks-vision';

/**
 * MediaPipe model & WASM CDN paths.
 * Sử dụng CDN chính thức để tránh phải tự host WASM + model files.
 */
const WASM_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm';
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite';

/** Ngưỡng confidence tối thiểu để coi là phát hiện khuôn mặt */
const MIN_DETECTION_CONFIDENCE = 0.5;

export interface FaceDetectionResult {
  /** Có phát hiện khuôn mặt hay không */
  faceDetected: boolean;
  /** Confidence score của khuôn mặt chính (0-1) */
  confidence: number;
}

const EMPTY_RESULT: FaceDetectionResult = {
  faceDetected: false,
  confidence: 0,
};

/**
 * Hook khởi tạo và quản lý MediaPipe FaceDetector (BlazeFace short-range).
 *
 * - Tải WASM runtime + model 1 lần duy nhất khi mount.
 * - Cung cấp hàm `detectFace(video)` trả boolean giống API cũ.
 * - Tự cleanup khi unmount.
 */
export function useFaceDetection() {
  const detectorRef = useRef<FaceDetector | null>(null);
  const [isModelLoaded, setIsModelLoaded] = useState(false);
  const [modelError, setModelError] = useState<string | null>(null);
  const lastTimestampRef = useRef<number>(-1);

  useEffect(() => {
    let cancelled = false;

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
        setIsModelLoaded(true);
        console.log('[MediaPipe] FaceDetector initialized successfully');
      } catch (err) {
        if (!cancelled) {
          const message =
            err instanceof Error ? err.message : 'Không thể tải model nhận diện khuôn mặt';
          console.error('[MediaPipe] Init error:', err);
          setModelError(message);
        }
      }
    }

    initDetector();

    return () => {
      cancelled = true;
      if (detectorRef.current) {
        detectorRef.current.close();
        detectorRef.current = null;
      }
    };
  }, []);

  /**
   * Detect khuôn mặt trên video frame hiện tại.
   * Drop-in replacement cho detectFacePresence() cũ.
   */
  const detectFace = useCallback(
    (video: HTMLVideoElement): FaceDetectionResult => {
      if (!detectorRef.current || video.readyState < 2) {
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
          return EMPTY_RESULT;
        }

        const best = detections.reduce((a, b) => {
          const confA = a.categories?.[0]?.score ?? 0;
          const confB = b.categories?.[0]?.score ?? 0;
          return confA >= confB ? a : b;
        });

        return {
          faceDetected: true,
          confidence: best.categories?.[0]?.score ?? 0,
        };
      } catch (err) {
        console.warn('[MediaPipe] Detection error:', err);
        return EMPTY_RESULT;
      }
    },
    []
  );

  return { detectFace, isModelLoaded, modelError };
}
