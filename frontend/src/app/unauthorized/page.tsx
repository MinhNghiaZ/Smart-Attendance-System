'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { LuShieldX, LuArrowLeft, LuLogIn } from 'react-icons/lu';

export default function UnauthorizedPage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-[#f0f6ff] to-[#e8f0fe] flex items-center justify-center p-6">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: 'easeOut' }}
        className="w-full max-w-md text-center"
      >
        {/* Shield Icon */}
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ delay: 0.2, type: 'spring', stiffness: 200, damping: 15 }}
          className="relative mx-auto mb-8"
        >
          {/* Outer glow */}
          <div className="absolute inset-0 w-32 h-32 mx-auto rounded-full bg-red-100/60 blur-xl" />

          <div className="relative w-28 h-28 mx-auto rounded-full bg-gradient-to-br from-red-400 to-red-600 flex items-center justify-center shadow-xl shadow-red-200/50">
            <LuShieldX className="w-14 h-14 text-white" strokeWidth={1.5} />
          </div>
        </motion.div>

        {/* Error Code */}
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.3 }}
          className="text-sm font-bold text-red-400 tracking-widest uppercase mb-2"
        >
          403 — Forbidden
        </motion.p>

        {/* Title */}
        <motion.h1
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="text-2xl sm:text-3xl font-bold text-gray-900 mb-3"
        >
          Không có quyền truy cập
        </motion.h1>

        {/* Description */}
        <motion.p
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
          className="text-gray-500 text-sm leading-relaxed mb-8 max-w-sm mx-auto"
        >
          Bạn không có quyền truy cập vào trang này.
          Vui lòng đăng nhập bằng tài khoản có quyền phù hợp hoặc quay lại trang trước.
        </motion.p>

        {/* Action Buttons */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.6 }}
          className="space-y-3"
        >
          <Link
            href="/login"
            className="flex items-center justify-center gap-2 w-full py-3.5 bg-gradient-to-r from-[#2563eb] to-[#1d4ed8] text-white font-semibold rounded-2xl shadow-lg shadow-blue-500/25 hover:shadow-xl hover:shadow-blue-500/35 active:scale-[0.98] transition-all duration-200 text-sm"
          >
            <LuLogIn className="w-4 h-4" />
            Đăng nhập lại
          </Link>

          <button
            onClick={() => history.back()}
            className="flex items-center justify-center gap-2 w-full py-3.5 bg-white border border-gray-200 text-gray-700 font-medium rounded-2xl hover:bg-gray-50 hover:border-gray-300 active:scale-[0.98] transition-all duration-200 text-sm shadow-sm"
          >
            <LuArrowLeft className="w-4 h-4" />
            Quay lại trang trước
          </button>
        </motion.div>

        {/* Help text */}
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.8 }}
          className="mt-8 text-xs text-gray-400"
        >
          Nếu bạn cho rằng đây là lỗi, vui lòng liên hệ quản trị viên.
        </motion.p>
      </motion.div>
    </div>
  );
}
