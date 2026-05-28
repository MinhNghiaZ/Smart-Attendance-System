'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import Webcam from 'react-webcam';
import { DotLottieReact } from '@lottiefiles/dotlottie-react';
import { LuCircleCheckBig, LuLoader, LuLightbulb } from 'react-icons/lu';
import { motion } from 'framer-motion';
import type { FaceResult } from '../_types';
import { parseCameraError, CameraErrorDetail } from '../_utils/cameraErrors';
import CameraErrorState from './CameraErrorState';

interface FaceVerifyStepProps {
  onVerify: () => void;
  isProcessing: boolean;
  result: FaceResult | null;
}

/**
 * Lightweight face presence detection using canvas pixel analysis.
 * Samples the center oval region of the webcam feed and checks for:
 * - Sufficient brightness (not too dark = camera blocked/no face)
 * - Sufficient color variance (skin tones vs uniform background)
 * Returns true if something face-like is present in the center.
 */
function detectFacePresence(video: HTMLVideoElement): boolean {
  const canvas = document.createElement('canvas');
  const size = 120;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return false;

  // Sample the center region of the video
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (vw === 0 || vh === 0) return false;

  const sx = (vw - vw * 0.4) / 2;
  const sy = (vh - vh * 0.45) / 2;
  const sw = vw * 0.4;
  const sh = vh * 0.45;

  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, size, size);
  const imageData = ctx.getImageData(0, 0, size, size);
  const data = imageData.data;

  let totalBrightness = 0;
  let skinPixels = 0;
  const pixelCount = size * size;

  for (let i = 0; i < data.length; i += 16) { // Sample every 4th pixel for performance
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const brightness = (r + g + b) / 3;
    totalBrightness += brightness;

    // Simple skin-tone detection (works for various skin colors)
    if (r > 60 && g > 40 && b > 20 && r > g && r > b && (r - g) > 10 && brightness > 50 && brightness < 230) {
      skinPixels++;
    }
  }

  const sampledPixels = Math.floor(pixelCount / 4);
  const avgBrightness = totalBrightness / sampledPixels;
  const skinRatio = skinPixels / sampledPixels;

  // Consider face present if: decent brightness AND some skin-tone pixels
  return avgBrightness > 40 && avgBrightness < 240 && skinRatio > 0.08;
}

export default function FaceVerifyStep({
  onVerify,
  isProcessing,
  result,
}: FaceVerifyStepProps) {
  const isVerified = result?.verified === true;
  const webcamRef = useRef<Webcam>(null);
  
  const [isCameraReady, setIsCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<CameraErrorDetail | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [facePresent, setFacePresent] = useState(false);
  const [detectionStatus, setDetectionStatus] = useState<'idle' | 'scanning' | 'detected' | 'lost'>('idle');
  
  const countdownTimerRef = useRef<NodeJS.Timeout | null>(null);
  const detectionIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const countdownValueRef = useRef<number>(3);

  // Clean up all timers on unmount
  useEffect(() => {
    return () => {
      if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
      if (detectionIntervalRef.current) clearInterval(detectionIntervalRef.current);
    };
  }, []);

  // Face presence detection loop
  useEffect(() => {
    if (!isCameraReady || isVerified || isUploading || isProcessing || cameraError) return;

    detectionIntervalRef.current = setInterval(() => {
      const video = webcamRef.current?.video;
      if (!video || video.readyState < 2) return;

      const present = detectFacePresence(video);
      setFacePresent(present);
    }, 400); // Check every 400ms

    return () => {
      if (detectionIntervalRef.current) clearInterval(detectionIntervalRef.current);
    };
  }, [isCameraReady, isVerified, isUploading, isProcessing, cameraError]);

  // React to face presence changes
  useEffect(() => {
    if (!isCameraReady || isVerified || isUploading || isProcessing) return;

    if (facePresent) {
      if (detectionStatus === 'idle' || detectionStatus === 'scanning') {
        // Face just appeared or still scanning - transition to detected and start countdown
        setDetectionStatus('detected');
        startCountdown();
      } else if (detectionStatus === 'lost') {
        // Face came back - resume countdown from where it left off
        setDetectionStatus('detected');
        resumeCountdown();
      }
    } else {
      if (detectionStatus === 'detected') {
        // Face disappeared while counting down - pause countdown
        pauseCountdown();
        setDetectionStatus('lost');
      }
    }
  }, [facePresent, isCameraReady, isVerified, isUploading, isProcessing]);

  const startCountdown = useCallback(() => {
    // Clear any existing countdown
    if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
    
    countdownValueRef.current = 3;
    setCountdown(3);
    
    countdownTimerRef.current = setInterval(() => {
      countdownValueRef.current -= 1;
      setCountdown(countdownValueRef.current);
      
      if (countdownValueRef.current <= 0) {
        clearInterval(countdownTimerRef.current!);
        captureAndUpload();
      }
    }, 1000);
  }, []);

  const resumeCountdown = useCallback(() => {
    if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
    
    // Resume from where we left off
    const remaining = countdownValueRef.current;
    if (remaining <= 0) return;
    
    setCountdown(remaining);
    
    countdownTimerRef.current = setInterval(() => {
      countdownValueRef.current -= 1;
      setCountdown(countdownValueRef.current);
      
      if (countdownValueRef.current <= 0) {
        clearInterval(countdownTimerRef.current!);
        captureAndUpload();
      }
    }, 1000);
  }, []);

  const pauseCountdown = useCallback(() => {
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
  }, []);

  const handleUserMedia = () => {
    setIsCameraReady(true);
    setCameraError(null);
    setDetectionStatus('scanning');
  };

  const handleUserMediaError = (error: string | DOMException) => {
    setCameraError(parseCameraError(error));
    setIsCameraReady(false);
    setDetectionStatus('idle');
  };

  const handleRetryCamera = () => {
    setCameraError(null);
    setIsCameraReady(false);
    setDetectionStatus('idle');
    setFacePresent(false);
    setCountdown(null);
    countdownValueRef.current = 3;
    if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
    if (detectionIntervalRef.current) clearInterval(detectionIntervalRef.current);
  };

  const restartDetection = () => {
    setIsUploading(false);
    setDetectionStatus('scanning');
    setFacePresent(false);
    setCountdown(null);
    countdownValueRef.current = 3;
  };

  const captureAndUpload = async () => {
    if (!webcamRef.current) return;
    
    // Stop detection while uploading
    if (detectionIntervalRef.current) clearInterval(detectionIntervalRef.current);
    
    setIsUploading(true);
    const imageSrc = webcamRef.current.getScreenshot();
    
    if (imageSrc) {
      try {
        const response = await fetch('/api/upload-temp', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ imageBase64: imageSrc }),
        });
        
        if (response.ok) {
          onVerify();
        } else {
          console.error('Failed to upload image');
          restartDetection();
        }
      } catch (error) {
        console.error('Error uploading:', error);
        restartDetection();
      }
    } else {
      restartDetection();
    }
  };

  // Determine the oval border color based on status
  const getOvalStroke = () => {
    if (detectionStatus === 'lost') return '#ef4444';       // Red when face lost
    if (detectionStatus === 'detected' && countdown !== null && countdown <= 1) return '#10b981'; // Green flash at 1s
    if (detectionStatus === 'detected') return '#3b82f6';   // Blue when detected
    if (detectionStatus === 'scanning') return '#f59e0b';   // Amber when scanning
    return '#ffffff';                                        // White default
  };

  // Determine title text
  const getTitleText = () => {
    if (detectionStatus === 'lost') return 'Khuôn mặt đã rời khung hình!';
    if (detectionStatus === 'detected') return 'Khuôn mặt hợp lệ ✓';
    if (detectionStatus === 'scanning') return 'Đang quét khuôn mặt...';
    return 'Đưa khuôn mặt vào khung hình';
  };

  // Determine subtitle text
  const getSubtitleText = () => {
    if (detectionStatus === 'lost') return 'Hãy đưa khuôn mặt trở lại khung tròn';
    if (detectionStatus === 'detected') return `Giữ yên! Tự động chụp sau ${countdown ?? 3}s...`;
    if (detectionStatus === 'scanning') return 'Hãy căn chỉnh khuôn mặt vào giữa khung tròn';
    return 'Đang chuẩn bị camera...';
  };

  // Determine subtitle color
  const getSubtitleClass = () => {
    if (detectionStatus === 'lost') return 'text-red-500 animate-pulse';
    if (detectionStatus === 'detected') return 'text-emerald-500';
    if (detectionStatus === 'scanning') return 'text-amber-500 animate-pulse';
    return 'text-gray-500';
  };

  return (
    <motion.div
      initial={{ opacity: 0, x: 30 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -30 }}
      transition={{ duration: 0.35, ease: 'easeOut' }}
      className="px-5 py-4 flex flex-col items-center"
    >
      {/* Title */}
      <div className="text-center mb-6">
        <h2 className="text-lg font-bold text-gray-900">
          {getTitleText()}
        </h2>
        <p className={`text-sm mt-1 font-semibold transition-colors duration-300 ${getSubtitleClass()}`}>
          {getSubtitleText()}
        </p>
      </div>

      {/* Face scan frame */}
      <div className="relative mb-5 w-full flex justify-center">
        <div className="relative w-[280px] h-[340px] rounded-3xl overflow-hidden bg-gray-900 shadow-xl">
          
          {/* Error State Overlay */}
          {cameraError && (
            <CameraErrorState error={cameraError} onRetry={handleRetryCamera} />
          )}

          {/* Webcam Feed */}
          {!isVerified && !cameraError && (
            <Webcam
              audio={false}
              ref={webcamRef}
              screenshotFormat="image/jpeg"
              videoConstraints={{
                facingMode: "user",
                width: 400,
                height: 500,
              }}
              onUserMedia={handleUserMedia}
              onUserMediaError={handleUserMediaError}
              className="absolute inset-0 w-full h-full object-cover"
              mirrored={true}
            />
          )}

          {/* Face Overlay Guideline - NO dark corners, just the oval outline */}
          {!isVerified && !cameraError && (
            <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center">
              {/* Oval guideline outline only */}
              <svg className="absolute inset-0 w-full h-full" xmlns="http://www.w3.org/2000/svg">
                <ellipse 
                  cx="50%" 
                  cy="45%" 
                  rx="90" 
                  ry="120" 
                  fill="none" 
                  stroke={getOvalStroke()} 
                  strokeWidth="3" 
                  strokeDasharray={detectionStatus === 'scanning' || detectionStatus === 'lost' ? '8 6' : 'none'}
                  className={detectionStatus === 'scanning' ? 'animate-pulse' : ''}
                  style={{
                    transition: 'stroke 0.3s ease',
                    filter: detectionStatus === 'detected' ? 'drop-shadow(0 0 6px rgba(59,130,246,0.5))' : 
                            detectionStatus === 'lost' ? 'drop-shadow(0 0 6px rgba(239,68,68,0.5))' : 'none'
                  }}
                />
              </svg>
              
              {/* Lottie Animation Overlay - shown during scanning */}
              {isCameraReady && detectionStatus === 'scanning' && (
                <div className="absolute w-[220px] h-[280px] -mt-6">
                  <DotLottieReact
                    src="/face-scan.json"
                    loop
                    autoplay
                    className="w-full h-full opacity-85"
                  />
                </div>
              )}
            </div>
          )}

          {/* Success State Overlay */}
          {isVerified && (
            <div className="absolute inset-0 flex items-center justify-center bg-emerald-50 border-4 border-emerald-400">
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 300, damping: 20 }}
              >
                <LuCircleCheckBig size={100} className="text-emerald-500" strokeWidth={1.2} />
              </motion.div>
            </div>
          )}

          {/* Loading / Uploading Overlay */}
          {(isUploading || isProcessing) && !isVerified && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 backdrop-blur-sm z-10 text-white">
              <LuLoader size={40} className="animate-spin text-blue-400 mb-3" />
              <p className="font-semibold">Đang xử lý ảnh...</p>
            </div>
          )}

          {/* Countdown Indicator */}
          {countdown !== null && countdown > 0 && !isUploading && !isProcessing && !isVerified && !cameraError && detectionStatus === 'detected' && (
            <div className="absolute bottom-6 left-0 right-0 flex justify-center z-10">
              <motion.div 
                key={countdown}
                initial={{ scale: 1.5, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.5, opacity: 0 }}
                className="w-16 h-16 rounded-full bg-white/90 backdrop-blur-md shadow-lg flex items-center justify-center"
              >
                <span className="text-3xl font-bold text-blue-600">{countdown}</span>
              </motion.div>
            </div>
          )}

          {/* Face Lost Warning Icon */}
          {detectionStatus === 'lost' && !isUploading && !isProcessing && !isVerified && (
            <div className="absolute bottom-6 left-0 right-0 flex justify-center z-10">
              <motion.div
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="w-16 h-16 rounded-full bg-red-500/90 backdrop-blur-md shadow-lg flex items-center justify-center"
              >
                <span className="text-2xl">⚠️</span>
              </motion.div>
            </div>
          )}

          {/* Camera Loading Text */}
          {!isCameraReady && !isVerified && !cameraError && (
            <div className="absolute inset-0 flex items-center justify-center text-gray-400 text-sm">
              Đang khởi động camera...
            </div>
          )}
        </div>
      </div>

      {/* Verified badge */}
      {isVerified && (
        <motion.div
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.2, type: 'spring', stiffness: 400, damping: 15 }}
          className="mb-5 bg-emerald-500 text-white px-5 py-2 rounded-full text-sm font-semibold shadow-lg shadow-emerald-200"
        >
          ✅ Đã chụp ảnh thành công
        </motion.div>
      )}

      {/* Tips box */}
      <div className="w-full bg-amber-50 border border-amber-100 rounded-2xl p-4">
        <div className="flex items-center gap-2 mb-2.5">
          <LuLightbulb size={16} className="text-amber-500" />
          <span className="text-sm font-bold text-amber-700">Lưu ý</span>
        </div>
        <ul className="space-y-1.5">
          {[
            'Giữ yên khuôn mặt trong khung tròn',
            'Đảm bảo ánh sáng đủ và rõ mặt',
            'Không đeo khẩu trang, kính râm',
            'Nếu bỏ mặt ra, đếm ngược sẽ tạm dừng',
          ].map((tip) => (
            <li
              key={tip}
              className="flex items-start gap-2 text-[13px] text-amber-800"
            >
              <span className="mt-0.5 text-amber-400">•</span>
              {tip}
            </li>
          ))}
        </ul>
      </div>
    </motion.div>
  );
}
