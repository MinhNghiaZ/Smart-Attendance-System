'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import dynamic from 'next/dynamic';

const DotLottieReact = dynamic(
  () => import('@lottiefiles/dotlottie-react').then((mod) => mod.DotLottieReact),
  { ssr: false }
);

import { PiCheckCircle, PiSpinner, PiLightbulb, PiWarning, PiWarningCircle, PiArrowCounterClockwise, PiBrain } from 'react-icons/pi';
import { motion } from 'framer-motion';
import type { FaceResult } from '../_types';
import { parseCameraError, CameraErrorDetail } from '../../../_utils/cameraErrors';
import CameraErrorState from './CameraErrorState';
import { CameraPolyfill } from '../../../_utils/CameraPolyfill';
import { checkForVirtualCamera, type VirtualCameraCheckResult } from '../../../_utils/VirtualCameraGuard';
import { useMediaPipeFace, type FaceStatus } from '@/lib/api/hooks/useMediaPipeFace';
import { cropFaceToSquare } from '@/lib/utils/imageCrop';
import { BoundingBox } from '@mediapipe/tasks-vision';
import toast from 'react-hot-toast';
import { useTranslations, useLocale } from 'next-intl';

interface FaceVerifyStepProps {
  onVerify: () => void;
  onReset: () => void;
  isProcessing: boolean;
  result: FaceResult | null;
}

// detectFacePresence() đã được thay thế bằng MediaPipe FaceDetector (useFaceDetection hook)

const VERIFY_STEPS = [
  { id: 1, label: 'Nhìn thẳng', instruction: 'Hãy nhìn thẳng vào giữa khung tròn' },
];

export default function FaceVerifyStep({
  onVerify,
  onReset,
  isProcessing,
  result,
}: FaceVerifyStepProps) {
  const t = useTranslations('Student');
  const language = useLocale();
  const isVerified = result?.verified === true;
  const isFailed = result !== null && result.verified === false;
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // MediaPipe face detection hook
  const { detectFace, isModelLoaded, modelError, modelProgress } = useMediaPipeFace();
  
  const [isCameraReady, setIsCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<CameraErrorDetail | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [facePresent, setFacePresent] = useState(false);
  const [confidence, setConfidence] = useState(0);
  const [detectionStatus, setDetectionStatus] = useState<'idle' | 'loading_model' | 'scanning' | 'detected' | 'lost'>('idle');
  const [virtualCameraBlocked, setVirtualCameraBlocked] = useState<VirtualCameraCheckResult | null>(null);

  const countdownTimerRef = useRef<NodeJS.Timeout | null>(null);
  const detectionIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const countdownValueRef = useRef<number>(3);
  const lastBoundingBoxRef = useRef<BoundingBox | null>(null);

  const currentStepInfo = VERIFY_STEPS[0];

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
        // Dừng stream ngay lập tức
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
            setDetectionStatus(isModelLoaded ? 'scanning' : 'loading_model');
          }).catch(err => {
            setCameraError(parseCameraError(err, language as 'vi' | 'en'));
            setDetectionStatus('idle');
          });
        };
      }
    } catch (err: any) {
      setCameraError(parseCameraError(err, language as 'vi' | 'en'));
      setDetectionStatus('idle');
    }
  }, [isModelLoaded, language]);

  useEffect(() => {
    if (isModelLoaded) {
      startCamera();
    }
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }
      if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
      if (detectionIntervalRef.current) clearInterval(detectionIntervalRef.current);
    };
  }, [startCamera, isModelLoaded]);

  // Khi model loaded sau khi camera đã sẵn sàng → chuyển sang scanning
  useEffect(() => {
    if (isModelLoaded && isCameraReady && detectionStatus === 'loading_model') {
      setDetectionStatus('scanning');
    }
  }, [isModelLoaded, isCameraReady, detectionStatus]);

  // Vòng lặp phát hiện khuôn mặt bằng MediaPipe
  useEffect(() => {
    if (!isCameraReady || !isModelLoaded || isVerified || isFailed || isUploading || isProcessing || cameraError) return;

    detectionIntervalRef.current = setInterval(() => {
      const video = videoRef.current;
      if (!video || video.readyState < 2) return;

      const result = detectFace(video);
      setFacePresent(result.faceDetected);
      setFaceStatus(result.status || 'none');
      setConfidence(result.confidence);
      if (result.boundingBox) {
        lastBoundingBoxRef.current = result.boundingBox;
      }
    }, 200); // MediaPipe nhanh → check 200ms (5fps)

    return () => {
      if (detectionIntervalRef.current) clearInterval(detectionIntervalRef.current);
    };
  }, [isCameraReady, isModelLoaded, isVerified, isFailed, isUploading, isProcessing, cameraError, detectFace]);

  const [faceStatus, setFaceStatus] = useState<FaceStatus>('none');

  // Điều khiển đếm ngược chụp ảnh tự động dựa trên hiện diện khuôn mặt
  useEffect(() => {
    if (!isCameraReady || isVerified || isFailed || isUploading || isProcessing) return;

    if (facePresent && faceStatus === 'good') {
      if (detectionStatus === 'idle' || detectionStatus === 'scanning' || detectionStatus === 'loading_model' || detectionStatus === 'lost') {
        setDetectionStatus('detected');
        startCountdown(); // Reset và đếm lại từ đầu khi có mặt
      }
    } else {
      if (detectionStatus === 'detected') {
        pauseCountdown();
        setDetectionStatus('lost');
        // Reset đếm ngược khi khuôn mặt ra ngoài hoặc không hợp lệ
        setCountdown(null);
        countdownValueRef.current = 3;
      }
    }
  }, [facePresent, faceStatus, isCameraReady, isVerified, isFailed, isUploading, isProcessing, detectionStatus]);

  const startCountdown = useCallback(() => {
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

  const handleRetryCamera = () => {
    setCameraError(null);
    setIsCameraReady(false);
    setDetectionStatus('idle');
    setFacePresent(false);
    setConfidence(0);
    setCountdown(null);
    countdownValueRef.current = 3;
    if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
    if (detectionIntervalRef.current) clearInterval(detectionIntervalRef.current);
    startCamera();
  };

  const restartDetection = () => {
    setIsUploading(false);
    setDetectionStatus('scanning');
    setFacePresent(false);
    setConfidence(0);
    setCountdown(null);
    countdownValueRef.current = 3;
  };

  const handleRetryVerification = () => {
    onReset();
    restartDetection();
  };

  const captureAndUpload = async () => {
    if (!videoRef.current) return;
    
    if (detectionIntervalRef.current) clearInterval(detectionIntervalRef.current);
    
    setIsUploading(true);

    let imageSrc: string | null = null;
    
    // Cắt 1:1 nếu có boundingBox, ngược lại chụp full
    if (lastBoundingBoxRef.current) {
      imageSrc = cropFaceToSquare(videoRef.current, lastBoundingBoxRef.current, 1.0, true);
    }
    
    // Fallback nếu không có box hoặc lỗi cắt
    if (!imageSrc) {
      const canvas = document.createElement('canvas');
      canvas.width = videoRef.current.videoWidth;
      canvas.height = videoRef.current.videoHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.translate(canvas.width, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
        imageSrc = canvas.toDataURL('image/jpeg', 0.8);
      }
    }
    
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
          const data = await response.json();
          if (data.error) {
            toast.error(data.error.message || 'Lỗi tải ảnh lên máy chủ.');
            restartDetection();
            return;
          }
          
          // Chuyển thẳng sang verify vì chỉ cần 1 ảnh
          onVerify();
        } else {
          let errorMsg = 'Không thể tải ảnh lên máy chủ. Vui lòng thử lại.';
          try {
            const data = await response.json();
            if (data?.error?.message) errorMsg = data.error.message;
          } catch {}
          toast.error(errorMsg);
          restartDetection();
        }
      } catch (error: any) {
        console.error('Error uploading:', error);
        toast.error(error.message || 'Lỗi kết nối mạng khi tải ảnh.');
        restartDetection();
      }
    } else {
      toast.error('Không lấy được ảnh chụp từ camera. Vui lòng thử lại.');
      restartDetection();
    }
  };

  const getOvalStroke = () => {
    if (detectionStatus === 'lost') return '#ef4444';       // Màu đỏ khi mất khuôn mặt
    if (detectionStatus === 'detected' && countdown !== null && countdown <= 1) return '#10b981'; // Nháy xanh lá ở giây cuối
    if (detectionStatus === 'detected') return '#3b82f6';   // Xanh dương khi phát hiện thấy mặt
    if (detectionStatus === 'scanning') return '#f59e0b';   // Màu cam khi đang quét
    if (detectionStatus === 'loading_model') return '#8b5cf6'; // Tím khi đang tải model
    return '#ffffff';
  };

  const getTitleText = () => {
    if (modelError) return language === 'vi' ? 'Không thể tải AI Model' : 'Cannot load AI Model';
    if (!isModelLoaded) return language === 'vi' ? 'Đang tải AI Model...' : 'Loading AI Model...';
    if (detectionStatus === 'loading_model') return language === 'vi' ? 'Đang khởi động Camera...' : 'Starting Camera...';
    if (detectionStatus === 'lost') return language === 'vi' ? 'Khuôn mặt đã rời khung hình!' : 'Face left the frame!';
    if (detectionStatus === 'detected') return language === 'vi' ? `Đang quét góc: Nhìn thẳng ✓` : `Scanning angle: Look Straight ✓`;
    if (detectionStatus === 'scanning') return language === 'vi' ? `Đang quét góc: Nhìn thẳng...` : `Scanning angle: Look Straight...`;
    return language === 'vi' ? 'Đưa khuôn mặt vào khung hình' : 'Fit your face inside the frame';
  };

  const getSubtitleText = () => {
    if (modelError) return language === 'vi' ? 'Vui lòng kiểm tra kết nối mạng và thử lại' : 'Please check your network and try again';
    if (!isModelLoaded) return language === 'vi' ? 'Lần đầu có thể mất vài giây...' : 'First time might take a few seconds...';
    if (detectionStatus === 'loading_model') return language === 'vi' ? 'Xin chờ trong giây lát...' : 'Please wait a moment...';
    if (detectionStatus === 'lost') return language === 'vi' ? 'Hãy đưa khuôn mặt trở lại khung viền' : 'Please return your face to the frame';
    if (detectionStatus === 'detected') {
      const pct = Math.round(confidence * 100);
      return language === 'vi' ? `Giữ yên! Tự động chụp sau ${countdown ?? 3}s... (${pct}%)` : `Keep steady! Auto capturing in ${countdown ?? 3}s... (${pct}%)`;
    }
    if (detectionStatus === 'scanning') return language === 'vi' ? 'Hãy nhìn thẳng vào giữa khung tròn' : 'Please look straight into the circle';
    return t("preparingCamera");
  };

  const getSubtitleClass = () => {
    if (modelError) return 'text-red-500';
    if (!isModelLoaded || detectionStatus === 'loading_model') return 'text-violet-500 animate-pulse';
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
        <div className={`relative w-[280px] h-[340px] rounded-[2.5rem] overflow-hidden bg-gray-950 shadow-2xl transition-all duration-700 ring-4 ${
            cameraError ? 'ring-white/10' : detectionStatus === 'detected' ? 'ring-blue-500 shadow-[0_0_60px_rgba(59,130,246,0.4)]' : detectionStatus === 'lost' ? 'ring-red-500 shadow-[0_0_60px_rgba(239,68,68,0.5)]' : detectionStatus === 'scanning' ? 'ring-violet-500/60 shadow-[0_0_40px_rgba(139,92,246,0.3)]' : 'ring-white/10'
          }`}>
          
          {/* Error State Overlay */}
          {cameraError && (
            <CameraErrorState error={cameraError} onRetry={handleRetryCamera} />
          )}

          {/* Video Feed */}
          {!isVerified && !cameraError && (
            <video
              ref={videoRef}
              playsInline
              muted
              className="absolute inset-0 w-full h-full object-cover scale-x-[-1]"
            />
          )}

          {/* Virtual Camera Blocked Overlay */}
          {virtualCameraBlocked && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-red-950/95 backdrop-blur-sm z-30 text-white px-5 text-center">
              <div className="w-16 h-16 rounded-full bg-red-500/20 flex items-center justify-center mb-4">
                <PiWarningCircle size={40} className="text-red-400" />
              </div>
              <p className="font-bold text-base mb-2">{t("virtualCameraBlocked")}</p>
              <p className="text-xs text-red-200 mb-1">
                {language === 'vi' ? 'Phát hiện phần mềm camera ảo:' : 'Virtual camera detected:'}
              </p>
              <p className="text-xs text-red-300 font-mono bg-red-900/50 px-3 py-1 rounded-lg mb-3">
                {virtualCameraBlocked.suspiciousDeviceName}
              </p>
              <p className="text-[11px] text-red-300/70 leading-relaxed max-w-[240px]">
                {t("virtualCameraBlockedDesc")}
              </p>
              <button
                onClick={handleRetryCamera}
                className="mt-4 flex items-center gap-2 px-5 py-2 rounded-xl bg-red-600 text-white text-sm font-semibold shadow-md transition-all active:scale-95 hover:bg-red-700 cursor-pointer"
              >
                <PiArrowCounterClockwise className="h-4 w-4" />
                {t("retry")}
              </button>
            </div>
          )}

          {/* Warning label inside camera when face is lost or invalid */}
          {isCameraReady && isModelLoaded && !cameraError && faceStatus !== 'good' && !isUploading && !isProcessing && !isVerified && !isFailed && (
            <div className="absolute top-4 left-4 right-4 bg-red-500/90 text-white text-[11px] font-bold py-2 px-3 rounded-xl flex items-center gap-2 shadow-lg backdrop-blur-sm z-10 animate-pulse">
              <span>⚠️</span>
              <span>
                {faceStatus === 'none' 
                  ? t("faceNotFound")
                  : faceStatus === 'too_close' 
                    ? t("faceTooClose")
                    : faceStatus === 'too_far'
                      ? t("faceTooFar")
                      : t("faceNotCentered")}
              </span>
            </div>
          )}

          {/* Model Error Overlay */}
          {modelError && !cameraError && !virtualCameraBlocked && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-gray-900/90 backdrop-blur-sm z-10 text-white px-4 text-center">
              <PiBrain size={48} className="text-red-400 mb-3" />
              <p className="font-semibold text-sm mb-2">
                {language === 'vi' ? 'Lỗi tải AI Model' : 'AI Model Load Error'}
              </p>
              <p className="text-xs text-gray-400">{modelError}</p>
            </div>
          )}

          {/* AI Model Loading Progress Indicator */}
          {!isModelLoaded && !modelError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-gray-900/95 backdrop-blur-sm z-30 text-white px-5 text-center">
              <PiBrain size={48} className="text-violet-400 mb-4 animate-pulse" />
              <p className="font-bold text-base mb-2">
                {language === 'vi' ? 'Đang tải AI Model' : 'Loading AI Model'}
              </p>
              <p className="text-[13px] text-gray-300 mb-6">
                {language === 'vi' ? 'Quá trình này chỉ diễn ra 1 lần duy nhất' : 'This only happens once'}
              </p>
              
              {/* Progress Bar */}
              <div className="w-full max-w-[200px] h-2.5 bg-gray-700 rounded-full overflow-hidden mb-2">
                <motion.div
                  className="h-full bg-violet-500 rounded-full"
                  initial={{ width: 0 }}
                  animate={{ width: `${modelProgress}%` }}
                  transition={{ ease: "easeOut", duration: 0.3 }}
                />
              </div>
              <span className="text-xs text-violet-300 font-semibold">{modelProgress}%</span>
            </div>
          )}

          {/* Model Loading Indicator for Camera (if AI loaded but camera slow) */}
          {isCameraReady && detectionStatus === 'loading_model' && isModelLoaded && (
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <PiBrain size={32} className="text-violet-400 animate-pulse mb-2" />
              <span className="text-xs text-violet-300 font-medium">
                {language === 'vi' ? 'Đang khởi động Camera...' : 'Starting Camera...'}
              </span>
            </div>
          )}

          {/* Confidence badge */}
          {detectionStatus === 'detected' && !isUploading && !isProcessing && !isVerified && (
            <div className="absolute top-3 left-3 z-10">
              <motion.div
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                className="bg-blue-600/80 backdrop-blur-md text-white text-[11px] font-semibold px-2.5 py-1 rounded-full shadow-lg"
              >
                {language === 'vi' ? 'Độ nhận diện' : 'Face match'}: {Math.round(confidence * 100)}%
              </motion.div>
            </div>
          )}

          {/* Failed State Overlay */}
          {isFailed && (
            <motion.div 
              initial={{ y: '100%', opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="absolute inset-0 flex flex-col items-center justify-center p-6 bg-black/60 backdrop-blur-xl ring-4 ring-inset ring-red-500 text-center z-20 rounded-[2.5rem]"
            >
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ delay: 0.1, type: 'spring', stiffness: 300, damping: 20 }}
                className="mb-5"
              >
                <PiWarningCircle size={80} className="text-red-400 drop-shadow-[0_0_20px_rgba(239,68,68,0.6)]" />
              </motion.div>
              <h3 className="text-xl font-extrabold text-white mb-2 leading-tight">
                {t("faceVerifyFailed")}
              </h3>
              <p className="text-sm text-red-200 mb-7 max-w-[220px] leading-relaxed">
                {result?.message || t("faceVerifyFailedDesc")}
              </p>
              <button
                onClick={handleRetryVerification}
                className="flex items-center gap-2.5 px-7 py-3 rounded-2xl bg-red-600 text-white font-bold text-sm shadow-[0_8px_30px_rgba(220,38,38,0.4)] transition-all active:scale-[0.97] hover:bg-red-500 cursor-pointer"
              >
                <PiArrowCounterClockwise className="h-5 w-5" />
                {t("retry")}
              </button>
            </motion.div>
          )}

          {/* Success State Overlay */}
          {isVerified && (
            <motion.div 
              initial={{ y: '100%', opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 backdrop-blur-xl ring-4 ring-inset ring-emerald-500 z-20 rounded-[2.5rem]"
            >
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ delay: 0.1, type: 'spring', stiffness: 300, damping: 20 }}
              >
                <PiCheckCircle size={100} className="text-emerald-400 drop-shadow-[0_0_30px_rgba(16,185,129,0.7)]" />
              </motion.div>
            </motion.div>
          )}

          {/* Loading / Uploading Overlay */}
          {(isUploading || isProcessing) && !isVerified && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 backdrop-blur-sm z-10 text-white">
              <PiSpinner size={40} className="animate-spin text-blue-400 mb-3" />
              <p className="font-semibold text-sm">{t("savingFace")}</p>
            </div>
          )}



          {/* Face Lost Warning Icon */}
          {detectionStatus === 'lost' && !isUploading && !isProcessing && !isVerified && (
            <div className="absolute bottom-6 left-0 right-0 flex justify-center z-10">
              <motion.div
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="w-16 h-16 rounded-full bg-red-500/90 backdrop-blur-md shadow-lg flex items-center justify-center text-white"
              >
                <PiWarning size={28} className="animate-pulse" />
              </motion.div>
            </div>
          )}

          {/* Camera Loading Text */}
          {!isCameraReady && !isVerified && !cameraError && (
            <div className="absolute inset-0 flex items-center justify-center text-gray-400 text-sm">
              {t("startingCamera")}
            </div>
          )}
        </div>
      </div>

      {/* Countdown Indicator */}
      <div className="h-16 flex items-center justify-center mb-4 w-full">
        {countdown !== null && countdown > 0 && !isUploading && !isProcessing && !isVerified && !cameraError && detectionStatus === 'detected' && (
          <motion.div 
            key={countdown}
            initial={{ scale: 1.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.5, opacity: 0 }}
            className="w-16 h-16 rounded-full bg-blue-600 shadow-lg flex items-center justify-center"
          >
            <span className="text-3xl font-bold text-white">{countdown}</span>
          </motion.div>
        )}
      </div>

      {/* AI Engine badge */}
      <div className="w-full flex justify-center mb-3">
        <div className="inline-flex items-center gap-1.5 bg-violet-50 border border-violet-100 rounded-full px-3 py-1">
          <PiBrain size={12} className="text-violet-500" />
          <span className="text-[11px] font-medium text-violet-600">
            {t("faceSystem")}
          </span>
        </div>
      </div>

      {/* Verified badge */}
      {isVerified && (
        <motion.div
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.2, type: 'spring', stiffness: 400, damping: 15 }}
          className="mb-5 bg-emerald-500 text-white px-5 py-2.5 rounded-full text-sm font-semibold shadow-lg shadow-emerald-200 flex items-center gap-2"
        >
          <PiCheckCircle size={18} className="shrink-0" />
          <span>{t("faceVerifySuccess")}</span>
        </motion.div>
      )}

      {/* Tips box */}
      <div className="w-full bg-amber-50 border border-amber-100 rounded-2xl p-4">
        <div className="flex items-center gap-2 mb-2.5">
          <PiLightbulb size={16} className="text-amber-500" />
          <span className="text-sm font-bold text-amber-700">{t("tips")}</span>
        </div>
        <ul className="space-y-1.5">
          {[
            t("tip1"),
            t("tip2"),
            t("tip3"),
            t("tip4"),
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
