'use client';

import { useEffect } from 'react';
import { motion } from 'framer-motion';
import { LuTriangleAlert, LuRefreshCw, LuHouse } from 'react-icons/lu';

export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Admin zone error:', error);
  }, [error]);

  return (
    <div className="min-h-[70vh] flex flex-col items-center justify-center p-8 bg-gray-50/50 rounded-3xl border border-gray-100/80 m-4">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="w-full max-w-md text-center"
      >
        {/* Warning Icon */}
        <div className="relative mx-auto mb-6 w-20 h-20">
          <div className="absolute inset-0 rounded-full bg-amber-100 animate-pulse" />
          <div className="relative w-20 h-20 rounded-full bg-amber-50 flex items-center justify-center border border-amber-200">
            <LuTriangleAlert className="w-10 h-10 text-amber-600" strokeWidth={1.5} />
          </div>
        </div>

        {/* Title */}
        <h2 className="text-2xl font-bold text-gray-900 mb-2">
          Khu vực quản trị gặp sự cố
        </h2>

        {/* Description */}
        <p className="text-gray-500 text-sm mb-8 px-4 leading-relaxed">
          Đã xảy ra lỗi trong quá trình tải dữ liệu quản trị viên. Vui lòng tải lại hoặc liên hệ quản trị viên hệ thống nếu lỗi tiếp diễn.
        </p>

        {/* Developer Info */}
        {process.env.NODE_ENV === 'development' && (
          <div className="mb-6 p-4 bg-gray-900 text-gray-200 rounded-xl text-left text-xs overflow-auto max-h-36 font-mono border border-gray-800">
            <p className="font-bold text-amber-400">{error.name}: {error.message}</p>
            {error.stack && <pre className="mt-1 whitespace-pre-wrap opacity-80">{error.stack}</pre>}
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 px-4">
          <button
            onClick={() => reset()}
            className="flex items-center justify-center gap-2 w-full sm:w-auto px-6 py-3 bg-gradient-to-r from-amber-600 to-yellow-600 text-white font-medium rounded-xl shadow-md hover:shadow-lg active:scale-[0.98] transition-all duration-200 text-sm cursor-pointer"
          >
            <LuRefreshCw className="w-4 h-4" />
            Thử lại
          </button>

          <a
            href="/admin/dashboard"
            className="flex items-center justify-center gap-2 w-full sm:w-auto px-6 py-3 bg-white border border-gray-200 text-gray-700 font-medium rounded-xl hover:bg-gray-50 active:scale-[0.98] transition-all duration-200 text-sm shadow-sm cursor-pointer"
          >
            <LuHouse className="w-4 h-4" />
            Về Dashboard
          </a>
        </div>
      </motion.div>
    </div>
  );
}
