'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import dynamic from 'next/dynamic';

const DotLottieReact = dynamic(
  () => import('@lottiefiles/dotlottie-react').then((mod) => mod.DotLottieReact),
  { ssr: false }
);

import { motion } from 'framer-motion';
import type { FaceRegisterStep } from '../_types';
import { parseCameraError, CameraErrorDetail } from '../../_utils/cameraErrors';
import CameraErrorState from './CameraErrorState';
import { CameraPolyfill } from '../../_utils/CameraPolyfill';
import { checkForVirtualCamera, type VirtualCameraCheckResult } from '../../_utils/VirtualCameraGuard';
import { useLanguage } from '@/context/LanguageContext';

interface CameraFrameProps {
  activeStep: FaceRegisterStep;
  capturedCount: number;
  capturedPreviews: Record<number, string>;
  isCapturing: boolean;
  onCapture: (imageSrc: string | null) => void;
}

/**
 * Thuật toán phát hiện sự hiện diện của khuôn mặt (Lightweight Face Presence Detection)
 * Trích xuất pixel vùng trung tâm và phân tích độ sáng + sắc độ màu da.
 */
function detectFacePresence(video: HTMLVideoElement): boolean {
  const canvas = document.createElement('canvas');
  const size = 120;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return false;

  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (vw === 0 || vh === 0) return false;

  // Lấy vùng khung trung tâm lớn hơn để yêu cầu mặt chiếm > 50%
  const sx = (vw - vw * 0.6) / 2;
  const sy = (vh - vh * 0.6) / 2;
  const sw = vw * 0.6;
  const sh = vh * 0.6;

  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, size, size);
  const imageData = ctx.getImageData(0, 0, size, size);
  const data = imageData.data;

  let totalBrightness = 0;
  let skinPixels = 0;
  const pixelCount = size * size;

  for (let i = 0; i < data.length; i += 16) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const brightness = (r + g + b) / 3;
    totalBrightness += brightness;

    // Phát hiện màu da cơ bản
    if (r > 60 && g > 40 && b > 20 && r > g && r > b && (r - g) > 10 && brightness > 50 && brightness < 230) {
      skinPixels++;
    }
  }

  const sampledPixels = Math.floor(pixelCount / 4);
  const avgBrightness = totalBrightness / sampledPixels;
  const skinRatio = skinPixels / sampledPixels;

  // Khuôn mặt phải chiếm trên 50% khung hình
  return avgBrightness > 40 && avgBrightness < 240 && skinRatio > 0.50;
}

/** 
 * Khung Camera chứa webcam thực tế, Lottie quét khuôn mặt,
 * và 3 khung khuôn mặt SVG tương ứng 3 góc: Thẳng, Trái, Phải.
 */
export default function CameraFrame({
  activeStep,
  capturedCount,
  capturedPreviews,
  isCapturing,
  onCapture,
}: CameraFrameProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [isCameraReady, setIsCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<CameraErrorDetail | null>(null);
  const [facePresent, setFacePresent] = useState(false);
  const [virtualCameraBlocked, setVirtualCameraBlocked] = useState<VirtualCameraCheckResult | null>(null);
  const { t, language } = useLanguage();

  // Khởi động camera bằng CameraPolyfill + kiểm tra Virtual Camera
  const startCamera = useCallback(async () => {
    try {
      setCameraError(null);
      setIsCameraReady(false);
      setVirtualCameraBlocked(null);
      
      const stream = await CameraPolyfill.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 640 } },
        audio: false
      });

      // ⚠️ SECURITY: Kiểm tra virtual camera TRƯỚC khi cho phép sử dụng
      const vcCheck = await checkForVirtualCamera(stream);
      if (vcCheck.isVirtual) {
        stream.getTracks().forEach(track => track.stop());
        setVirtualCameraBlocked(vcCheck);
        console.warn('[Security] Virtual camera detected:', vcCheck.suspiciousDeviceName);
        return;
      }
      
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.onloadedmetadata = () => {
          videoRef.current?.play().then(() => {
            setIsCameraReady(true);
          }).catch(err => {
            setCameraError(parseCameraError(err, language));
          });
        };
      }
    } catch (err: any) {
      setCameraError(parseCameraError(err, language));
    }
  }, [language]);

  useEffect(() => {
    startCamera();
    return () => {
      // Dừng camera khi component unmount
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }
    };
  }, [startCamera]);

  // Vòng lặp phát hiện khuôn mặt mỗi 400ms
  useEffect(() => {
    if (!isCameraReady || isCapturing || cameraError) return;

    const interval = setInterval(() => {
      const video = videoRef.current;
      if (!video || video.readyState < 2) return;

      const present = detectFacePresence(video);
      setFacePresent(present);
    }, 400);

    return () => clearInterval(interval);
  }, [isCameraReady, isCapturing, cameraError]);

  const handleRetryCamera = () => {
    startCamera();
  };

  const capturePhoto = useCallback(() => {
    if (!videoRef.current || !facePresent) return;
    
    // Tạo canvas để chụp ảnh từ video
    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth;
    canvas.height = videoRef.current.videoHeight;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      // Scale -1, 1 để lật ảnh (mirror) như khi nhìn vào gương
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      const imageSrc = canvas.toDataURL('image/jpeg', 0.8);
      onCapture(imageSrc);
    }
  }, [onCapture, facePresent]);

  // Màu sắc động của khung hướng dẫn dựa trên việc phát hiện khuôn mặt
  const strokeColor = facePresent ? '#3b82f6' : '#ef4444'; // Xanh khi có mặt, Đỏ khi mất mặt



  return (
    <>
      {/* CSS Keyframes for custom horizontal animations */}
      <style dangerouslySetInnerHTML={{ __html: `
        @keyframes bounceHorizontal {
          0%, 100% { transform: translateX(0); }
          50% { transform: translateX(-6px); }
        }
        @keyframes bounceHorizontalRight {
          0%, 100% { transform: translateX(0); }
          50% { transform: translateX(6px); }
        }
        .animate-bounce-horizontal {
          animation: bounceHorizontal 1.5s infinite;
        }
        .animate-bounce-horizontal-right {
          animation: bounceHorizontalRight 1.5s infinite;
        }
      `}} />

      {/* Camera Container */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.3, duration: 0.4 }}
        className="flex justify-center mb-5"
      >
        <div
          className={`relative w-[280px] h-[340px] rounded-3xl overflow-hidden bg-gray-900 shadow-xl border-4 transition-all duration-500 ${
            cameraError ? 'border-white' : facePresent ? 'border-blue-500 shadow-blue-500/50' : 'border-red-500 shadow-red-500/50'
          }`}
        >
          {/* Error State */}
          {cameraError && (
            <CameraErrorState error={cameraError} onRetry={handleRetryCamera} />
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
          {!cameraError && (
            <video
              ref={videoRef}
              playsInline
              muted
              className="absolute inset-0 w-full h-full object-cover scale-x-[-1]"
            />
          )}

          {/* Warning label inside camera when face is lost */}
          {isCameraReady && !cameraError && !facePresent && (
            <div className="absolute top-4 left-4 right-4 bg-red-500/90 text-white text-[11px] font-bold py-2 px-3 rounded-xl flex items-center gap-2 shadow-lg backdrop-blur-sm z-10 animate-pulse">
              <span>⚠️</span>
              <span>{t("faceGuideCircle")}</span>
            </div>
          )}

          {/* Guideline Overlays and Lottie Scanner */}
          {!cameraError && isCameraReady && (
            <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center">
              <div className={`absolute w-[260px] h-[300px] transition-opacity duration-500 pointer-events-none ${cameraError ? 'opacity-0' : 'opacity-90'}`}>
                {activeStep.id === 1 && (
                  <DotLottieReact src="/lottie/face-straight.json" loop autoplay className="w-full h-full drop-shadow-md" />
                )}
              </div>
            </div>
          )}

          {/* Camera startup loader */}
          {!cameraError && !isCameraReady && (
            <div className="absolute inset-0 flex items-center justify-center text-gray-400 text-sm bg-gray-950">
              <div className="flex flex-col items-center gap-2">
                <div className="h-8 w-8 rounded-full border-2 border-gray-600 border-t-blue-500 animate-spin" />
                <span>{t("startingCamera")}</span>
              </div>
            </div>
          )}

          {/* Processing overlay */}
          {isCapturing && (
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

      {/* Capture Button */}
      <motion.button
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4 }}
        onClick={capturePhoto}
        disabled={isCapturing || !isCameraReady || !!cameraError || !facePresent || !!virtualCameraBlocked}
        className={`w-full rounded-2xl py-4 text-base font-bold text-white shadow-lg transition-all duration-300 active:scale-[0.97] ${
          isCapturing || !isCameraReady || !!cameraError || !facePresent || !!virtualCameraBlocked
            ? 'bg-gray-300 shadow-none cursor-not-allowed text-gray-500'
            : 'bg-gradient-to-r from-[#2563eb] to-[#1d4ed8] shadow-blue-300/40 hover:shadow-xl'
        }`}
      >
        {isCapturing
          ? t("processing")
          : !isCameraReady
            ? t("preparingCamera")
            : !facePresent
              ? t("faceGuideFrame")
              : t("capture")}
      </motion.button>
    </>
  );
}
