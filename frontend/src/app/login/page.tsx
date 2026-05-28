"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  LuScanFace,
  LuShieldCheck,
  LuUser,
  LuLock,
  LuEye,
  LuEyeOff,
  LuChrome,
  LuArrowRight,
} from "react-icons/lu";

import { loginSchema } from "@/lib/validators";
import toast from "react-hot-toast";

export default function LoginPage() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState<{ username?: string; password?: string }>({});
  const [shake, setShake] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});

    const result = loginSchema.safeParse({ username, password });
    if (!result.success) {
      const fieldErrors: { username?: string; password?: string } = {};
      result.error.issues.forEach((err) => {
        const path = err.path[0] as "username" | "password";
        fieldErrors[path] = err.message;
      });
      setErrors(fieldErrors);
      setShake(true);
      setTimeout(() => setShake(false), 500);
      toast.error("Vui lòng điền đầy đủ thông tin đăng nhập.");
      return;
    }

    setIsLoading(true);
    console.log("Login attempt:", { username, password, rememberMe });
    
    // Giả lập API call với các tài khoản kiểm thử
    setTimeout(() => {
      setIsLoading(false);
      if (username === "admin" && password === "admin123") {
        toast.success("Đăng nhập Admin thành công!");
        router.push("/admin/dashboard");
      } else if (username === "student" && password === "student123") {
        toast.success("Đăng nhập Sinh viên thành công!");
        router.push("/student/dashboard");
      } else {
        setShake(true);
        setTimeout(() => setShake(false), 500);
        toast.error("Tên đăng nhập hoặc mật khẩu không chính xác.");
      }
    }, 1200);
  };

  return (
    <div className="min-h-screen max-w-[480px] mx-auto relative overflow-hidden bg-white">
      {/* ===== TOP GRADIENT SECTION ===== */}
      <div className="relative h-[46vh] min-h-[340px] bg-gradient-to-br from-[#2563eb] via-[#3b82f6] to-[#1d4ed8] overflow-hidden">
        {/* Animated floating particles */}
        <div className="absolute inset-0 overflow-hidden">
          <motion.div
            className="absolute w-64 h-64 rounded-full bg-white/5 -top-20 -left-20"
            animate={{ scale: [1, 1.2, 1], rotate: [0, 90, 0] }}
            transition={{ duration: 20, repeat: Infinity, ease: "linear" }}
          />
          <motion.div
            className="absolute w-48 h-48 rounded-full bg-white/5 top-10 -right-16"
            animate={{ scale: [1.2, 1, 1.2], rotate: [0, -90, 0] }}
            transition={{ duration: 15, repeat: Infinity, ease: "linear" }}
          />
          <motion.div
            className="absolute w-32 h-32 rounded-full bg-white/8 bottom-32 left-8"
            animate={{ y: [0, -20, 0] }}
            transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
          />
        </div>

        {/* Content */}
        <div className="relative z-10 flex flex-col items-center justify-center h-full px-6 pb-12">
          {/* Icon group */}
          <motion.div
            initial={{ scale: 0.9, opacity: 1 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 200, damping: 15, delay: 0.1 }}
            className="relative mb-5"
          >
            <div className="w-24 h-24 rounded-2xl bg-white/15 backdrop-blur-md flex items-center justify-center border border-white/20 shadow-lg shadow-blue-900/20">
              <LuScanFace className="w-14 h-14 text-white" strokeWidth={1.5} />
            </div>
            {/* Shield badge */}
            <motion.div
              initial={{ scale: 0.8 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", stiffness: 300, damping: 15, delay: 0.2 }}
              className="absolute -bottom-2 -right-2 w-9 h-9 rounded-xl bg-emerald-500 flex items-center justify-center shadow-lg shadow-emerald-600/40 border-2 border-white/30"
            >
              <LuShieldCheck className="w-5 h-5 text-white" strokeWidth={2} />
            </motion.div>
          </motion.div>

          {/* Title */}
          <motion.h1
            initial={{ y: 5, opacity: 1 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.1, duration: 0.3 }}
            className="text-4xl font-bold text-white tracking-wider font-heading"
          >
            ĐIỂM DANH
          </motion.h1>

          {/* Subtitle */}
          <motion.p
            initial={{ y: 5, opacity: 1 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.15, duration: 0.3 }}
            className="mt-2 text-white/75 text-sm tracking-wide"
          >
            Xác thực bằng khuôn mặt &amp; vị trí
          </motion.p>
        </div>

        {/* City Skyline Silhouette */}
        <div className="absolute bottom-0 left-0 right-0 h-20">
          <svg
            viewBox="0 0 480 80"
            fill="none"
            preserveAspectRatio="none"
            className="w-full h-full"
          >
            {/* Buildings silhouette */}
            <path
              d="M0 80 V50 H15 V30 H25 V50 H40 V35 H50 V20 H55 V10 H60 V20 H65 V35 H80 V50 H95 V40 H110 V50 H125 V25 H135 V15 H140 V25 H150 V50 H165 V45 H175 V30 H180 V18 H185 V30 H190 V45 H200 V50 H215 V40 H225 V28 H230 V15 H235 V8 H240 V15 H245 V28 H250 V40 H260 V50 H275 V35 H290 V50 H305 V42 H315 V30 H320 V22 H325 V30 H330 V42 H340 V50 H355 V38 H365 V25 H375 V50 H390 V45 H400 V32 H405 V20 H410 V32 H415 V45 H425 V50 H440 V40 H450 V50 H465 V45 H480 V80 Z"
              fill="rgba(255,255,255,0.06)"
            />
            {/* Closer buildings */}
            <path
              d="M0 80 V60 H20 V45 H30 V35 H35 V45 H45 V60 H70 V50 H85 V60 H100 V42 H110 V60 H130 V55 H140 V40 H145 V30 H150 V40 H155 V55 H170 V60 H190 V48 H200 V38 H205 V28 H210 V38 H215 V48 H230 V60 H250 V55 H260 V42 H270 V60 H290 V50 H300 V60 H320 V52 H330 V40 H335 V32 H340 V40 H345 V52 H360 V60 H380 V48 H390 V60 H410 V55 H420 V45 H425 V55 H435 V60 H450 V52 H460 V60 H480 V80 Z"
              fill="rgba(255,255,255,0.08)"
            />
          </svg>
        </div>

        {/* Wave divider */}
        <div className="absolute -bottom-1 left-0 right-0">
          <svg viewBox="0 0 480 32" fill="none" preserveAspectRatio="none" className="w-full h-8">
            <path
              d="M0 32 L0 16 Q60 0 120 12 Q180 24 240 8 Q300 -4 360 12 Q420 28 480 10 L480 32 Z"
              fill="white"
            />
          </svg>
        </div>
      </div>

      {/* ===== BOTTOM FORM SECTION ===== */}
      <motion.div
        initial={{ y: 20, opacity: 1 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.1, duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-20 -mt-6 bg-white rounded-t-3xl px-6 pt-8 pb-10 min-h-[54vh]"
      >
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Username Input */}
          <motion.div
            initial={{ x: -10, opacity: 1 }}
            animate={shake ? { x: [-10, 10, -10, 10, 0] } : { x: 0, opacity: 1 }}
            transition={shake ? { duration: 0.4 } : { delay: 0.15, duration: 0.3 }}
          >
            <label className="block text-sm font-medium text-gray-700 mb-1.5">
              Tên đăng nhập
            </label>
            <div className="relative group">
              <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                <LuUser className={`w-5 h-5 transition-colors duration-200 ${errors.username ? 'text-red-500' : 'text-gray-400 group-focus-within:text-blue-500'}`} />
              </div>
              <input
                type="text"
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  if (errors.username) setErrors(prev => ({ ...prev, username: undefined }));
                }}
                placeholder="Nhập tên đăng nhập"
                className={`w-full pl-12 pr-4 py-3.5 bg-gray-50 border rounded-2xl text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:bg-white transition-all duration-200 text-sm ${
                  errors.username
                    ? 'border-red-500 focus:ring-red-500/20 focus:border-red-500'
                    : 'border-gray-200 focus:ring-blue-500/30 focus:border-blue-500'
                }`}
              />
            </div>
            {errors.username && (
              <p className="mt-1.5 text-xs text-red-500 font-medium pl-1">{errors.username}</p>
            )}
          </motion.div>

          {/* Password Input */}
          <motion.div
            initial={{ x: -10, opacity: 1 }}
            animate={shake ? { x: [-10, 10, -10, 10, 0] } : { x: 0, opacity: 1 }}
            transition={shake ? { duration: 0.4 } : { delay: 0.2, duration: 0.3 }}
          >
            <label className="block text-sm font-medium text-gray-700 mb-1.5">
              Mật khẩu
            </label>
            <div className="relative group">
              <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                <LuLock className={`w-5 h-5 transition-colors duration-200 ${errors.password ? 'text-red-500' : 'text-gray-400 group-focus-within:text-blue-500'}`} />
              </div>
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errors.password) setErrors(prev => ({ ...prev, password: undefined }));
                }}
                placeholder="Nhập mật khẩu"
                className={`w-full pl-12 pr-12 py-3.5 bg-gray-50 border rounded-2xl text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:bg-white transition-all duration-200 text-sm ${
                  errors.password
                    ? 'border-red-500 focus:ring-red-500/20 focus:border-red-500'
                    : 'border-gray-200 focus:ring-blue-500/30 focus:border-blue-500'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute inset-y-0 right-0 pr-4 flex items-center text-gray-400 hover:text-blue-500 transition-colors duration-200"
              >
                {showPassword ? (
                  <LuEyeOff className="w-5 h-5" />
                ) : (
                  <LuEye className="w-5 h-5" />
                )}
              </button>
            </div>
            {errors.password && (
              <p className="mt-1.5 text-xs text-red-500 font-medium pl-1">{errors.password}</p>
            )}
          </motion.div>

          {/* Remember / Forgot password */}
          <motion.div
            initial={{ y: 5, opacity: 1 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.25, duration: 0.3 }}
            className="flex items-center justify-between"
          >
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="w-4 h-4 rounded-md border-gray-300 text-blue-600 focus:ring-blue-500/30 accent-blue-600"
              />
              <span className="text-sm text-gray-600">Ghi nhớ đăng nhập</span>
            </label>
            <button
              type="button"
              className="text-sm text-blue-600 hover:text-blue-700 font-medium transition-colors duration-200"
            >
              Quên mật khẩu?
            </button>
          </motion.div>

          {/* Login Button */}
          <motion.div
            initial={{ y: 5, opacity: 1 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.3, duration: 0.3 }}
          >
            <button
              type="submit"
              disabled={isLoading}
              className="w-full relative py-4 bg-gradient-to-r from-[#2563eb] to-[#1d4ed8] text-white font-semibold rounded-2xl shadow-lg shadow-blue-500/30 hover:shadow-xl hover:shadow-blue-500/40 active:scale-[0.98] disabled:opacity-80 disabled:cursor-not-allowed transition-all duration-200 text-sm flex items-center justify-center gap-2 overflow-hidden group"
            >
              {/* Shimmer effect */}
              <div className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 bg-gradient-to-r from-transparent via-white/15 to-transparent" />

              {isLoading ? (
                <motion.div
                  className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full"
                  animate={{ rotate: 360 }}
                  transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                />
              ) : (
                <>
                  <span>Đăng nhập</span>
                  <LuArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform duration-200" />
                </>
              )}
            </button>
          </motion.div>

          {/* Divider */}
          <motion.div
            initial={{ opacity: 1 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.35, duration: 0.3 }}
            className="flex items-center gap-3 py-1"
          >
            <div className="flex-1 h-px bg-gray-200" />
            <span className="text-xs text-gray-400 whitespace-nowrap">hoặc đăng nhập với</span>
            <div className="flex-1 h-px bg-gray-200" />
          </motion.div>

          {/* Google Login Button */}
          <motion.div
            initial={{ y: 5, opacity: 1 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.4, duration: 0.3 }}
          >
            <button
              type="button"
              className="w-full py-3.5 bg-white border border-gray-200 rounded-2xl text-gray-700 font-medium hover:bg-gray-50 hover:border-gray-300 active:scale-[0.98] transition-all duration-200 text-sm flex items-center justify-center gap-3 shadow-sm hover:shadow-md"
            >
              <LuChrome className="w-5 h-5 text-blue-500" />
              <span>Đăng nhập với Google</span>
            </button>
          </motion.div>

          {/* Sign up link */}
          <motion.p
            initial={{ opacity: 1 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.45, duration: 0.3 }}
            className="text-center text-sm text-gray-500 pt-2"
          >
            Chưa có tài khoản?{" "}
            <button
              type="button"
              className="text-blue-600 hover:text-blue-700 font-semibold transition-colors duration-200"
            >
              Đăng ký
            </button>
          </motion.p>
        </form>
      </motion.div>
    </div>
  );
}
