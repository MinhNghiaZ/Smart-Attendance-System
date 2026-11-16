'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import dynamic from 'next/dynamic';



import { PiWarning, PiArrowCounterClockwise } from 'react-icons/pi';
import { motion } from 'framer-motion';
import type { FaceRegisterStep } from '../_types';
import { parseCameraError, CameraErrorDetail } from '../../_utils/cameraErrors';
import CameraErrorState from './CameraErrorState';
import { CameraPolyfill } from '../../_utils/CameraPolyfill';
import { checkForVirtualCamera, type VirtualCameraCheckResult } from '../../_utils/VirtualCameraGuard';
import { useTranslations, useLocale } from 'next-intl';

import { useMediaPipeFace, evaluateFacePosition, type FaceStatus } from '@/lib/api/hooks/useMediaPipeFace';
import { cropFaceToSquare } from '@/lib/utils/imageCrop';
import { BoundingBox } from '@mediapipe/tasks-vision';

interface CameraFrameProps {
  activeStep: FaceRegisterStep;
  capturedCount: number;
  capturedPreviews: Record<number, string>;
  isCapturing: boolean;
  error?: string | null;
  onRetry?: () => void;
  onCapture: (imageSrc: string | null) => void;
}

export default function CameraFrame({
  activeStep,
  capturedCount,
  capturedPreviews,
  isCapturing,
  error,
  onRetry,
  onCapture,
}: CameraFrameProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [isCameraReady, setIsCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<CameraErrorDetail | null>(null);
  const [virtualCameraBlocked, setVirtualCameraBlocked] = useState<VirtualCameraCheckResult | null>(null);
  const language = useLocale();
  const t = useTranslations('Student');

  const [facePresent, setFacePresent] = useState(false);
  const [faceStatus, setFaceStatus] = useState<FaceStatus>('none');
  const [autoCapturing, setAutoCapturing] = useState(false);
  
  // Handler khi MediaPipe xác định khuôn mặt đã ổn định đủ thời gian
  const handleAutoCapture = useCallback((boundingBox: BoundingBox) => {
    const video = videoRef.current;
    if (!video || autoCapturing) return;
    if (evaluateFacePosition(boundingBox, video.videoWidth, video.videoHeight) !== 'good') {
      return;
    }
    setAutoCapturing(true);
    
    // Cắt khuôn mặt với padding 1.0 (100%) theo chuẩn của InsightFace
    const imageSrc = cropFaceToSquare(video, boundingBox, 1.0, true);
    onCapture(imageSrc);
    
    // Reset state auto-capturing sau khi onCapture hoàn thành (có thể isCapturing sẽ chặn UI rồi)
    setTimeout(() => {
       setAutoCapturing(false);
    }, 1000);
  }, [onCapture, autoCapturing]);

  const { detectFace, isModelLoaded, modelError, modelProgress } = useMediaPipeFace(
    handleAutoCapture,
    isCameraReady && !isCapturing && !error && !cameraError && !virtualCameraBlocked // Chỉ bật auto capture khi sẵn sàng và không có lỗi
  );

  const startCamera = useCallback(async () => {
    try {
      setCameraError(null);
      setIsCameraReady(false);
      setVirtualCameraBlocked(null);
      
      const stream = await CameraPolyfill.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 640 } },
        audio: false
      });

      const vcCheck = await checkForVirtualCamera(stream);
      if (vcCheck.isVirtual) {
        stream.getTracks().forEach(track => track.stop());
        setVirtualCameraBlocked(vcCheck);
        return;
      }
      
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.onloadedmetadata = () => {
          videoRef.current?.play().then(() => {
            setIsCameraReady(true);
          }).catch(err => {
            setCameraError(parseCameraError(err, language as 'vi' | 'en'));
          });
        };
      }
    } catch (err: any) {
      setCameraError(parseCameraError(err, language as 'vi' | 'en'));
    }
  }, [language]);

  useEffect(() => {
    startCamera();
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }
    };
  }, [startCamera]);

  // Vòng lặp phát hiện khuôn mặt liên tục để update UI
  useEffect(() => {
    if (!isCameraReady || isCapturing || Boolean(error) || cameraError || !isModelLoaded) return;

    const interval = setInterval(() => {
      const video = videoRef.current;
      if (!video) return;

      const result = detectFace(video);
      setFacePresent(result.faceDetected);
      setFaceStatus(result.status || 'none');
    }, 100);

    return () => clearInterval(interval);
  }, [isCameraReady, isCapturing, error, cameraError, isModelLoaded, detectFace]);

  const handleRetryCamera = () => {
    startCamera();
  };

  return (
    <>
      {/* Camera Container */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.3, duration: 0.4 }}
        className="flex justify-center mb-5"
      >
        <div
          className={`relative w-[280px] h-[340px] rounded-[2.5rem] overflow-hidden bg-gray-950 shadow-2xl transition-all duration-700 ring-4 ${
            cameraError || modelError ? 'ring-white/10' : faceStatus === 'good' ? 'ring-blue-500 shadow-[0_0_60px_rgba(59,130,246,0.4)]' : 'ring-red-500 shadow-[0_0_60px_rgba(239,68,68,0.5)]'
          }`}
        >
          {/* Error State */}
          {cameraError && (
            <CameraErrorState error={cameraError} onRetry={handleRetryCamera} />
          )}

          {/* Model Error */}
          {modelError && !cameraError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-red-950/95 z-30 text-white px-5 text-center">
              <p className="font-bold text-sm mb-1.5">{t("aiModelLoadError")}</p>
              <p className="text-xs text-red-200">{modelError}</p>
            </div>
          )}

          {/* Virtual Camera Blocked */}
          {virtualCameraBlocked && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-red-950/95 backdrop-blur-sm z-30 text-white px-5 text-center">
              <div className="w-14 h-14 rounded-full bg-red-500/20 flex items-center justify-center mb-3">
                <span className="text-3xl">⛔</span>
              </div>
              <p className="font-bold text-sm mb-1.5">{t("virtualCameraBlocked")}</p>
              <p className="text-[11px] text-red-200 mb-1">{t("detected")}</p>
              <p className="text-[11px] text-red-300 font-mono bg-red-900/50 px-2.5 py-1 rounded-lg mb-2.5">
                {virtualCameraBlocked.suspiciousDeviceName}
              </p>
              <p className="text-[10px] text-red-300/70 leading-relaxed max-w-[220px] mb-3">
                {t("virtualCameraBlockedDesc")}
              </p>
              <button
                onClick={handleRetryCamera}
                className="px-4 py-1.5 rounded-xl bg-red-600 text-white text-xs font-semibold transition-all active:scale-95 hover:bg-red-700 cursor-pointer"
              >
                {t("retry")}
              </button>
            </div>
          )}

          {/* Video Stream */}
          {!cameraError && !modelError && (
            <video
              ref={videoRef}
              playsInline
              muted
              className="absolute inset-0 w-full h-full object-cover scale-x-[-1]"
            />
          )}

          {/* Warning label inside camera when face is lost or invalid */}
          {isCameraReady && isModelLoaded && !cameraError && faceStatus !== 'good' && !isCapturing && (
            <div className="absolute top-4 left-4 right-4 bg-red-500/90 text-white text-[11px] font-bold py-2 px-3 rounded-xl flex items-center gap-2 shadow-lg backdrop-blur-sm z-10 animate-pulse">
              <span>⚠️</span>
              <span>
                {faceStatus === 'none' 
                  ? t("faceGuideCircle") 
                  : faceStatus === 'too_close' 
                    ? t("faceTooClose") 
                    : faceStatus === 'too_far'
                      ? t("faceTooFar")
                      : faceStatus === 'not_facing_camera' ? t("faceLookStraight") : t("faceNotCentered")}
              </span>
            </div>
          )}

          {/* AI Model Loading / Camera starting */}
          {!cameraError && (!isCameraReady || !isModelLoaded) && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-gray-300 text-sm bg-gray-950/80 backdrop-blur-sm z-20">
              <div className="h-10 w-10 rounded-full border-4 border-gray-600 border-t-blue-500 animate-spin mb-3" />
              <span className="font-medium">
                {!isModelLoaded ? t("loadingModelProgress", { progress: modelProgress }) : t("startingCamera")}
              </span>
            </div>
          )}

          {/* Error overlay with Retry Button */}
          {error && !isCapturing && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/75 backdrop-blur-md z-30 text-white p-6 text-center">
              <div className="w-16 h-16 rounded-full bg-amber-500/20 border-2 border-amber-500 flex items-center justify-center mb-3 shadow-lg shadow-amber-500/20">
                <PiWarning className="w-8 h-8 text-amber-400" />
              </div>
              <p className="font-bold text-sm text-red-200 mb-4 max-w-[260px] leading-relaxed">
                {error}
              </p>
              {onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="flex items-center gap-2 px-6 py-3 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold text-sm shadow-xl shadow-blue-500/30 active:scale-95 transition-all cursor-pointer"
                >
                  <PiArrowCounterClockwise className="w-4 h-4" />
                  <span>{t("retry")}</span>
                </button>
              )}
            </div>
          )}

          {/* Processing overlay */}
          {(isCapturing || autoCapturing) && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 backdrop-blur-sm z-10 text-white">
              <div className="h-10 w-10 rounded-full border-4 border-blue-300 border-t-blue-600 animate-spin mb-3" />
              <p className="font-semibold text-sm">{t("uploadingImage")}</p>
            </div>
          )}
        </div>
      </motion.div>

      {/* Step Instruction */}
      <motion.div
        key={activeStep?.id || 'step'}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-center mb-6"
      >
        <p className="text-sm font-semibold text-gray-700">
          {t("lookStraightCamera")}
        </p>
      </motion.div>

      {/* Capture Indicator or Retry Button */}
      {error && onRetry ? (
        <motion.button
          type="button"
          onClick={onRetry}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full rounded-2xl py-4 text-base font-bold text-center bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white shadow-lg shadow-blue-300/40 active:scale-[0.98] transition-all cursor-pointer flex items-center justify-center gap-2"
        >
          <PiArrowCounterClockwise className="w-5 h-5" />
          <span>{t("retry")}</span>
        </motion.button>
      ) : (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className={`w-full rounded-2xl py-4 text-base font-bold text-center shadow-lg transition-all duration-300 ${
            isCapturing || autoCapturing
              ? 'bg-blue-600 text-white'
              : !isCameraReady || !isModelLoaded
                ? 'bg-gray-200 text-gray-500'
                : faceStatus !== 'good'
                  ? 'bg-red-100 text-red-600'
                  : 'bg-green-100 text-green-700 border border-green-300 shadow-green-300/40'
          }`}
        >
          {isCapturing || autoCapturing
            ? t("processing")
            : !isModelLoaded
              ? t("loadingModelProgress", { progress: modelProgress })
              : !isCameraReady
                ? t("preparingCamera")
                : faceStatus === 'none'
                  ? t("faceGuideFrame")
                  : faceStatus === 'too_close'
                    ? t("faceTooClose")
                    : faceStatus === 'too_far'
                      ? t("faceTooFar")
                      : faceStatus === 'not_facing_camera'
                        ? t('faceLookStraight')
                      : faceStatus === 'not_centered'
                        ? t("faceNotCentered")
                        : t("keepFaceStill")}
        </motion.div>
      )}
    </>
  );
}
