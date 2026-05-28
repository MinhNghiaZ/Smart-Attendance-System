'use client';

import { useEffect } from 'react';
import { motion } from 'framer-motion';
import { LuCircleAlert, LuRefreshCw, LuHouse } from 'react-icons/lu';

export default function StudentError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Student zone error:', error);
  }, [error]);

  return (
    <div className="min-h-[80vh] flex flex-col items-center justify-center p-6 text-center">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.3 }}
        className="w-full max-w-sm"
      >
        {/* Warning Icon */}
        <div className="relative mx-auto mb-6 w-20 h-20">
          <div className="absolute inset-0 rounded-full bg-red-100 animate-pulse" />
          <div className="relative w-20 h-20 rounded-full bg-red-50 flex items-center justify-center border border-red-200">
            <LuCircleAlert className="w-10 h-10 text-red-500" strokeWidth={1.5} />
          </div>
        </div>

        {/* Title */}
        <h2 className="text-xl font-bold text-gray-900 mb-2">
          Đã xảy ra lỗi
        </h2>

        {/* Description */}
        <p className="text-gray-500 text-sm mb-6 px-4">
          Hệ thống gặp lỗi khi tải trang sinh viên. Vui lòng thử lại hoặc quay lại trang chính.
        </p>

        {/* Action Buttons */}
        <div className="space-y-2.5 px-4">
          <button
            onClick={() => reset()}
            className="flex items-center justify-center gap-2 w-full py-3 bg-gradient-to-r from-red-500 to-rose-600 text-white font-medium rounded-xl shadow-md shadow-red-500/10 hover:shadow-lg hover:shadow-red-500/20 active:scale-[0.98] transition-all duration-200 text-sm cursor-pointer"
          >
            <LuRefreshCw className="w-4 h-4" />
            Thử lại
          </button>

          <a
            href="/student/dashboard"
            className="flex items-center justify-center gap-2 w-full py-3 bg-white border border-gray-200 text-gray-700 font-medium rounded-xl hover:bg-gray-50 active:scale-[0.98] transition-all duration-200 text-sm shadow-sm cursor-pointer"
          >
            <LuHouse className="w-4 h-4" />
            Về Dashboard
          </a>
        </div>
      </motion.div>
    </div>
  );
}
