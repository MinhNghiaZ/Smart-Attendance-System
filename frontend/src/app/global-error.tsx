'use client';

import { useEffect } from 'react';
import { motion } from 'framer-motion';
import { PiWarning, PiArrowClockwise, PiHouse } from 'react-icons/pi';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Log the error to an error reporting service
    console.error('Global Error Boundary caught:', error);
  }, [error]);

  return (
    <html lang="en">
      <body className="min-h-screen bg-gradient-to-br from-[#fef2f2] to-[#fee2e2] flex items-center justify-center p-6 font-sans">
        <div className="w-full max-w-md text-center">
          {/* Animated Error Icon */}
          <div className="relative mx-auto mb-8 w-28 h-28">
            {/* Outer pulse effect */}
            <div className="absolute inset-0 rounded-full bg-red-200/50 animate-ping" />
            <div className="relative w-28 h-28 rounded-full bg-gradient-to-br from-red-500 to-rose-600 flex items-center justify-center shadow-xl shadow-red-200/50">
              <PiWarning className="w-14 h-14 text-white" />
            </div>
          </div>

          {/* Error Code */}
          <p className="text-sm font-bold text-red-600 tracking-widest uppercase mb-2">
            500 — Application Error
          </p>

          {/* Title */}
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 mb-3">
            Đã xảy ra sự cố hệ thống
          </h1>

          {/* Description */}
          <p className="text-gray-600 text-sm leading-relaxed mb-8 max-w-sm mx-auto">
            Ứng dụng gặp lỗi không mong muốn. Vui lòng tải lại trang hoặc quay lại trang chủ.
          </p>

          {/* Error Stack/Message details in developer mode */}
          {process.env.NODE_ENV === 'development' && (
            <div className="mb-6 p-4 bg-red-950 text-red-200 rounded-xl text-left text-xs overflow-auto max-h-40 font-mono">
              <p className="font-bold">{error.name}: {error.message}</p>
              {error.stack && <pre className="mt-2 whitespace-pre-wrap">{error.stack}</pre>}
            </div>
          )}

          {/* Action Buttons */}
          <div className="space-y-3">
            <button
              onClick={() => reset()}
              className="flex items-center justify-center gap-2 w-full py-3.5 bg-gradient-to-r from-red-600 to-rose-600 text-white font-semibold rounded-2xl shadow-lg shadow-red-500/25 hover:shadow-xl hover:shadow-red-500/35 active:scale-[0.98] transition-all duration-200 text-sm cursor-pointer"
            >
              <PiArrowClockwise className="w-4 h-4" />
              Thử lại
            </button>

            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a
              href="/"
              className="flex items-center justify-center gap-2 w-full py-3.5 bg-white border border-gray-200 text-gray-700 font-medium rounded-2xl hover:bg-gray-50 hover:border-gray-300 active:scale-[0.98] transition-all duration-200 text-sm shadow-sm cursor-pointer"
            >
              <PiHouse className="w-4 h-4" />
              Về trang chủ
            </a>
          </div>

          {/* Help text */}
          <p className="mt-8 text-xs text-gray-400">
            Nếu sự cố tiếp tục xảy ra, vui lòng thông báo cho bộ phận kỹ thuật.
          </p>
        </div>
      </body>
    </html>
  );
}
