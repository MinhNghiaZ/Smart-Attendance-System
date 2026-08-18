"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  PiScanSmiley,
  PiShieldCheck,
  PiUser,
  PiLock,
  PiEye,
  PiEyeSlash,
  PiGoogleLogo,
  PiArrowRight,
} from "react-icons/pi";
import { GoogleOAuthProvider, useGoogleLogin } from "@react-oauth/google";
import axios from "axios";
import { MOCK_USERS } from "@/app/(desktop)/admin/users/_utils";

import { loginSchema } from "@/lib/validators";
import toast from "react-hot-toast";
import { useLanguage } from "@/context/LanguageContext";
import { useTranslations, useLocale } from "next-intl";
import { useLogin, useGoogleLoginMutation } from "@/lib/api/hooks/auth";

function LoginForm() {
  const router = useRouter();
  const { setLanguage } = useLanguage();
  const t = useTranslations("Login");
  const language = useLocale();
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [errors, setErrors] = useState<{ username?: string; password?: string }>({});
  const [shake, setShake] = useState(false);

  const { mutate: login, isPending } = useLogin();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    
    // Chuẩn hóa tên đăng nhập thành chữ thường (lowercase) và loại bỏ null byte
    const normalizedUsername = username.replace(/\0/g, '').trim().toLowerCase();

    const result = loginSchema.safeParse({ username: normalizedUsername, password });
    if (!result.success) {
      const fieldErrors: { username?: string; password?: string } = {};
      result.error.issues.forEach((err) => {
        const path = err.path[0] as "username" | "password";
        fieldErrors[path] = err.message;
      });
      setErrors(fieldErrors);
      setShake(true);
      setTimeout(() => setShake(false), 500);
      toast.error(t("loginFieldsRequired"));
      return;
    }

    console.log("Login attempt:", { username: normalizedUsername, password, rememberMe });
    
    login(
      { username: normalizedUsername, password, rememberMe },
      {
        onSuccess: (data: any) => {
          toast.success(t("loginSuccess" + (data.role ? data.role.charAt(0).toUpperCase() + data.role.slice(1) : "")));
          if (data.role === "admin") {
            window.location.href = "/admin/dashboard";
          } else if (data.role === "lecturer") {
            window.location.href = "/lecturer/dashboard";
          } else {
            if (data.hasRegisteredFace === false) {
              window.location.href = "/student/face-register";
            } else {
              window.location.href = "/student/dashboard";
            }
          }
        },
        onError: (err: any) => {
          setShake(true);
          setTimeout(() => setShake(false), 500);
          
          let translatedError = err?.message || t("loginError");
          if (err?.code) {
             // Look up translated error by code, fallback to raw message
             const key = `errors.${err.code}` as any;
             const translation = t(key);
             if (translation && !translation.startsWith("Login.errors")) {
                translatedError = translation;
             }
          }
          
          toast.error(translatedError);
        },
      }
    );
  };

  const { mutate: googleLoginApi, isPending: isGoogleApiLoading } = useGoogleLoginMutation();

  const loginWithGoogle = useGoogleLogin({
    onSuccess: (tokenResponse) => {
      googleLoginApi(
        { token: tokenResponse.access_token },
        {
          onSuccess: (data: any) => {
            toast.success(t("loginSuccess" + (data.role ? data.role.charAt(0).toUpperCase() + data.role.slice(1) : "")));
            if (data.role === "admin") {
              window.location.href = "/admin/dashboard";
            } else if (data.role === "lecturer") {
              window.location.href = "/lecturer/dashboard";
            } else {
              if (data.hasRegisteredFace === false) {
                window.location.href = "/student/face-register";
              } else {
                window.location.href = "/student/dashboard";
              }
            }
          },
          onError: (err: any) => {
            let translatedError = err?.message || t("loginError");
            if (err?.code) {
               const key = `errors.${err.code}` as any;
               const translation = t(key);
               if (translation && !translation.startsWith("Login.errors")) {
                  translatedError = translation;
               }
            }
            toast.error(translatedError);
          },
        }
      );
    },
    onError: () => toast.error("Đăng nhập bằng Google thất bại"),
  });

  return (
    <div className="min-h-dvh flex flex-col w-full max-w-[480px] mx-auto relative overflow-hidden bg-white">
      {/* Floating Language Switcher at Top Right */}
      <div className="absolute top-4 right-4 z-50">
        <button
          type="button"
          onClick={() => setLanguage(language === "vi" ? "en" : "vi")}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/20 hover:bg-white/30 backdrop-blur-md transition-colors shadow-sm overflow-hidden cursor-pointer"
          title={language === "vi" ? "Switch to English" : "Chuyển sang Tiếng Việt"}
          aria-label="Đổi ngôn ngữ"
        >
          <img
            src={language === "vi" ? "/flag-vn.svg" : "/flag-uk.svg"}
            alt={language === "vi" ? "Tiếng Việt" : "English"}
            className="h-5 w-7 object-cover rounded shadow-sm"
          />
        </button>
      </div>

      {/* ===== TOP GRADIENT SECTION ===== */}
      <div className="relative h-[40vh] min-h-[280px] shrink-0 bg-gradient-to-br from-[#2563eb] via-[#3b82f6] to-[#1d4ed8] overflow-hidden">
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
              <PiScanSmiley className="w-14 h-14 text-white" />
            </div>
            {/* Shield badge */}
            <motion.div
              initial={{ scale: 0.8 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", stiffness: 300, damping: 15, delay: 0.2 }}
              className="absolute -bottom-2 -right-2 w-9 h-9 rounded-xl bg-emerald-500 flex items-center justify-center shadow-lg shadow-emerald-600/40 border-2 border-white/30"
            >
              <PiShieldCheck className="w-5 h-5 text-white" />
            </motion.div>
          </motion.div>

          {/* Title */}
          <motion.h1
            initial={{ y: 5, opacity: 1 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.1, duration: 0.3 }}
            className="text-4xl font-bold text-white tracking-wider font-heading"
          >
            {t("loginTitle")}
          </motion.h1>

          {/* Subtitle */}
          <motion.p
            initial={{ y: 5, opacity: 1 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.15, duration: 0.3 }}
            className="mt-2 text-white/75 text-sm tracking-wide"
          >
            {t("loginSubtitle")}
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
        className="relative z-20 -mt-6 bg-white rounded-t-[2.5rem] px-6 pt-10 pb-10 flex-1 shadow-[0_-10px_40px_rgba(0,0,0,0.1)]"
      >
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Username Input */}
          <motion.div
            initial={{ x: -10, opacity: 1 }}
            animate={shake ? { x: [-10, 10, -10, 10, 0] } : { x: 0, opacity: 1 }}
            transition={shake ? { duration: 0.4 } : { delay: 0.15, duration: 0.3 }}
          >
            <label className="block text-sm font-medium text-gray-700 mb-1.5">
              {t("username")}
            </label>
            <div className="relative group">
              <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none z-10">
                <PiUser className={`w-5 h-5 transition-colors duration-200 ${errors.username ? 'text-red-500' : 'text-gray-400 group-focus-within:text-blue-500'}`} />
              </div>
              <input
                type="text"
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  if (errors.username) setErrors(prev => ({ ...prev, username: undefined }));
                }}
                placeholder={t("usernamePlaceholder")}
                className={`w-full pl-12 pr-4 py-3.5 bg-slate-50/70 backdrop-blur-sm border rounded-2xl text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-4 focus:bg-white transition-all duration-300 text-sm shadow-inner hover:bg-slate-50 ${
                  errors.username
                    ? 'border-red-500 focus:ring-red-500/20 focus:border-red-500'
                    : 'border-slate-200 focus:ring-blue-500/20 focus:border-blue-500 hover:border-slate-300'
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
              {t("password")}
            </label>
            <div className="relative group">
              <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none z-10">
                <PiLock className={`w-5 h-5 transition-colors duration-200 ${errors.password ? 'text-red-500' : 'text-gray-400 group-focus-within:text-blue-500'}`} />
              </div>
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errors.password) setErrors(prev => ({ ...prev, password: undefined }));
                }}
                placeholder={t("passwordPlaceholder")}
                className={`w-full pl-12 pr-12 py-3.5 bg-slate-50/70 backdrop-blur-sm border rounded-2xl text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-4 focus:bg-white transition-all duration-300 text-sm shadow-inner hover:bg-slate-50 ${
                  errors.password
                    ? 'border-red-500 focus:ring-red-500/20 focus:border-red-500'
                    : 'border-slate-200 focus:ring-blue-500/20 focus:border-blue-500 hover:border-slate-300'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute inset-y-0 right-0 pr-4 flex items-center text-gray-400 hover:text-blue-500 transition-colors duration-200"
              >
                {showPassword ? (
                  <PiEyeSlash className="w-5 h-5" />
                ) : (
                  <PiEye className="w-5 h-5" />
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
              <span className="text-sm text-gray-600">{t("rememberMe")}</span>
            </label>
            <button
              type="button"
              className="text-sm text-blue-600 hover:text-blue-700 font-medium transition-colors duration-200"
            >
              {t("forgotPassword")}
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
              disabled={isPending || isGoogleLoading}
              className="w-full relative py-4 bg-gradient-to-r from-[#2563eb] to-[#1e3a8a] text-white font-bold rounded-2xl shadow-[0_8px_30px_rgb(37,99,235,0.3)] hover:shadow-[0_8px_40px_rgb(37,99,235,0.5)] active:scale-[0.97] disabled:opacity-80 disabled:cursor-not-allowed transition-all duration-300 text-sm flex items-center justify-center gap-2 overflow-hidden group"
            >
              {/* Shimmer effect */}
              <div className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 bg-gradient-to-r from-transparent via-white/15 to-transparent" />

              {isPending ? (
                <motion.div
                  className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full"
                  animate={{ rotate: 360 }}
                  transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                />
              ) : (
                <>
                  <span>{t("loginButton")}</span>
                  <PiArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform duration-200" />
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
            <span className="text-xs text-gray-400 whitespace-nowrap">{t("orLoginWith")}</span>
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
              disabled={isPending || isGoogleApiLoading}
              onClick={() => loginWithGoogle()}
              className="w-full py-3.5 bg-white border border-gray-200 rounded-2xl text-gray-700 font-medium hover:bg-gray-50 hover:border-gray-300 active:scale-[0.98] transition-all duration-200 text-sm flex items-center justify-center gap-3 shadow-sm hover:shadow-md disabled:opacity-80 disabled:cursor-not-allowed"
            >
              {isGoogleApiLoading ? (
                <motion.div
                  className="w-5 h-5 border-2 border-gray-300 border-t-gray-600 rounded-full"
                  animate={{ rotate: 360 }}
                  transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                />
              ) : (
                <PiGoogleLogo className="w-5 h-5 text-blue-500" />
              )}
              <span>{t("googleLogin")}</span>
            </button>
          </motion.div>

          {/* Sign up link */}
          <motion.p
            initial={{ opacity: 1 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.45, duration: 0.3 }}
            className="text-center text-sm text-gray-500 pt-2"
          >
            {t("noAccount")}{" "}
            <button
              type="button"
              className="text-blue-600 hover:text-blue-700 font-semibold transition-colors duration-200"
            >
              {t("signUp")}
            </button>
          </motion.p>
        </form>
      </motion.div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <GoogleOAuthProvider clientId={process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "TODO_CLIENT_ID"}>
      <LoginForm />
    </GoogleOAuthProvider>
  );
}

