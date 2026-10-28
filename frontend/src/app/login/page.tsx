"use client";

import { useState, useEffect } from "react";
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
  PiArrowLeft,
} from "react-icons/pi";
import { GoogleOAuthProvider, useGoogleLogin } from "@react-oauth/google";

import { loginSchema } from "@/lib/validators";
import toast from "react-hot-toast";
import { useLanguage } from "@/context/LanguageContext";
import { useTranslations, useLocale } from "next-intl";
import {
  useLogin,
  useGoogleLoginMutation,
  useVerify2FA,
  useResend2FA,
} from "@/lib/api/hooks/auth";

function LoginForm() {
  const router = useRouter();
  const { setLanguage } = useLanguage();
  const t = useTranslations("Login");
  const language = useLocale();
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ username?: string; password?: string }>({});
  const [shake, setShake] = useState(false);

  // 2FA state
  const [is2FA, setIs2FA] = useState(false);
  const [twoFactorData, setTwoFactorData] = useState<{
    tempToken: string;
    maskedEmail: string;
    cooldown: number;
  } | null>(null);
  const [otp, setOtp] = useState("");
  const [cooldownSeconds, setCooldownSeconds] = useState(120);

  const { mutate: login, isPending } = useLogin();
  const { mutate: verify2FA, isPending: isVerifying2FA } = useVerify2FA();
  const { mutate: resend2FA, isPending: isResending2FA } = useResend2FA();
  const { mutate: googleLoginApi, isPending: isGoogleApiLoading } = useGoogleLoginMutation();

  // Cooldown countdown timer
  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = setInterval(() => {
      setCooldownSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  // Khôi phục tên đăng nhập nếu người dùng đã tích "Ghi nhớ đăng nhập" trước đó
  useEffect(() => {
    try {
      const saved = localStorage.getItem("remembered_username");
      if (saved) {
        setUsername(saved);
        setRememberMe(true);
      }
    } catch {
      // Bỏ qua lỗi nếu localStorage bị chặn
    }
  }, []);

  const handleLoginSuccess = (data: any) => {
    try {
      if (rememberMe && username.trim()) {
        localStorage.setItem("remembered_username", username.trim());
      } else {
        localStorage.removeItem("remembered_username");
      }
    } catch {
      // Bỏ qua lỗi localStorage
    }

    const userRole = data?.role || (data?.user?.role?.roleName) || (data?.user?.role);

    toast.success(
      t("loginSuccess" + (userRole ? userRole.charAt(0).toUpperCase() + userRole.slice(1) : ""))
    );

    if (userRole === "admin") {
      window.location.href = "/admin/dashboard";
    } else if (userRole === "lecturer") {
      window.location.href = "/lecturer/dashboard";
    } else if (userRole === "student") {
      if (data.hasRegisteredFace === false) {
        window.location.href = "/student/face-register";
      } else {
        window.location.href = "/student/dashboard";
      }
    } else {
      window.location.href = "/";
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});

    // Chuẩn hóa tên đăng nhập thành chữ thường và loại bỏ null byte
    const normalizedUsername = username.replace(/\0/g, "").trim().toLowerCase();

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

    login(
      { username: normalizedUsername, password, rememberMe, locale: language },
      {
        onSuccess: (data: any) => {
          if (data?.requires2FA) {
            setTwoFactorData({
              tempToken: data.tempToken,
              maskedEmail: data.maskedEmail,
              cooldown: data.cooldownSeconds ?? 120,
            });
            setCooldownSeconds(data.cooldownSeconds ?? 120);
            setIs2FA(true);
            toast.success(t("otpSent") || "Mã xác thực đã được gửi về email của bạn.");
            return;
          }
          handleLoginSuccess(data);
        },
        onError: (err: any) => {
          setShake(true);
          setTimeout(() => setShake(false), 500);

          let translatedError = err?.response?.data?.message || err?.message || t("loginError");
          if (err?.code) {
            const key = `errors.${err.code}` as any;
            try {
              if (t.has(key)) {
                translatedError = t(key);
              }
            } catch {
              // Fallback
            }
          }

          toast.error(translatedError);
        },
      }
    );
  };

  const handleVerify2FA = (e: React.FormEvent) => {
    e.preventDefault();
    if (!otp || otp.trim().length !== 6) {
      toast.error(t("invalidOtp") || "Vui lòng nhập đủ 6 chữ số OTP.");
      return;
    }
    if (!twoFactorData) return;

    verify2FA(
      { tempToken: twoFactorData.tempToken, otp: otp.trim() },
      {
        onSuccess: (data: any) => {
          handleLoginSuccess(data);
        },
        onError: (err: any) => {
          toast.error(err?.response?.data?.message || err?.message || t("invalidOtp"));
        },
      }
    );
  };

  const handleResend2FA = () => {
    if (cooldownSeconds > 0 || !twoFactorData || isResending2FA) return;
    resend2FA(
      { tempToken: twoFactorData.tempToken, locale: language },
      {
        onSuccess: (res: any) => {
          toast.success(res.message || t("otpSent"));
          setCooldownSeconds(res.cooldownSeconds ?? 120);
        },
        onError: (err: any) => {
          toast.error(err?.response?.data?.message || err?.message || "Không thể gửi lại mã");
        },
      }
    );
  };

  const loginWithGoogle = useGoogleLogin({
    onSuccess: (tokenResponse) => {
      googleLoginApi(
        { token: tokenResponse.access_token },
        {
          onSuccess: (data: any) => {
            handleLoginSuccess(data);
          },
          onError: (err: any) => {
            const errorMsg =
              err?.response?.data?.message || err?.message || t("googleLoginFailed");
            toast.error(errorMsg);
          },
        }
      );
    },
    onError: () => {
      toast.error(t("googleLoginFailed"));
    },
  });

  return (
    <div className="min-h-dvh flex flex-col lg:flex-row bg-slate-50 relative selection:bg-blue-600 selection:text-white">
      {/* ===== LANGUAGE SWITCHER (TOP-RIGHT FIXED) ===== */}
      <div className="fixed top-4 right-4 z-50">
        <button
          onClick={() => setLanguage(language === "vi" ? "en" : "vi")}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/20 lg:bg-white backdrop-blur-md border border-white/30 lg:border-slate-200 shadow-sm hover:shadow-md transition-all duration-200 cursor-pointer"
          title={language === "vi" ? "Switch to English" : "Chuyển sang Tiếng Việt"}
          aria-label="Đổi ngôn ngữ"
        >
          <img
            src={language === "vi" ? "/flag-vn.svg" : "/flag-uk.svg"}
            alt={language === "vi" ? "Tiếng Việt" : "English"}
            className="h-4 w-6 object-cover rounded shadow-xs"
          />
          <span className="text-xs font-semibold uppercase text-white lg:text-slate-700">
            {language === "vi" ? "VI" : "EN"}
          </span>
        </button>
      </div>

      {/* ===== DESKTOP LEFT HERO COLUMN ===== */}
      <div className="hidden lg:flex lg:w-1/2 xl:w-[52%] min-h-dvh bg-gradient-to-br from-[#2563eb] via-[#1d4ed8] to-[#1e3a8a] relative flex-col justify-between p-12 xl:p-16 overflow-hidden text-white select-none">
        {/* Animated floating particles */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <motion.div
            className="absolute w-96 h-96 rounded-full bg-white/5 -top-24 -left-24 blur-2xl"
            animate={{ scale: [1, 1.25, 1], rotate: [0, 90, 0] }}
            transition={{ duration: 25, repeat: Infinity, ease: "linear" }}
          />
          <motion.div
            className="absolute w-80 h-80 rounded-full bg-white/5 top-1/3 -right-20 blur-xl"
            animate={{ scale: [1.2, 1, 1.2], rotate: [0, -90, 0] }}
            transition={{ duration: 20, repeat: Infinity, ease: "linear" }}
          />
          <motion.div
            className="absolute w-56 h-56 rounded-full bg-white/8 bottom-28 left-16 blur-lg"
            animate={{ y: [0, -30, 0] }}
            transition={{ duration: 10, repeat: Infinity, ease: "easeInOut" }}
          />
        </div>

        {/* Top brand header */}
        <div className="relative z-10 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white/15 backdrop-blur-md flex items-center justify-center border border-white/20 shadow-inner">
            <PiScanSmiley className="w-6 h-6 text-white" />
          </div>
          <div>
            <span className="font-heading font-bold text-lg tracking-wider text-white">Smart Attendance</span>
            <p className="text-[11px] text-white/70 font-medium tracking-wide">Enterprise Solution</p>
          </div>
        </div>

        {/* Center hero content */}
        <div className="relative z-10 flex flex-col items-center justify-center text-center my-auto py-10">
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 200, damping: 15, delay: 0.1 }}
            className="relative mb-8"
          >
            <div className="w-28 h-28 xl:w-32 xl:h-32 rounded-3xl bg-white/15 backdrop-blur-md flex items-center justify-center border border-white/20 shadow-2xl shadow-blue-950/40">
              <PiScanSmiley className="w-16 h-16 xl:w-20 xl:h-20 text-white" />
            </div>
            <motion.div
              initial={{ scale: 0.8 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", stiffness: 300, damping: 15, delay: 0.2 }}
              className="absolute -bottom-2 -right-2 w-10 h-10 xl:w-11 xl:h-11 rounded-2xl bg-emerald-500 flex items-center justify-center shadow-lg shadow-emerald-600/40 border-2 border-white/30"
            >
              <PiShieldCheck className="w-6 h-6 xl:w-7 xl:h-7 text-white" />
            </motion.div>
          </motion.div>

          <motion.h1
            initial={{ y: 10, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.15, duration: 0.4 }}
            className="text-4xl xl:text-5xl font-extrabold text-white tracking-wider font-heading uppercase"
          >
            {t("loginTitle")}
          </motion.h1>
        </div>

        {/* City skyline silhouette */}
        <div className="absolute bottom-0 left-0 right-0 h-24 pointer-events-none opacity-30">
          <svg viewBox="0 0 480 80" fill="none" preserveAspectRatio="none" className="w-full h-full">
            <path
              d="M0 80 V50 H15 V30 H25 V50 H40 V35 H50 V20 H55 V10 H60 V20 H65 V35 H80 V50 H95 V40 H110 V50 H125 V25 H135 V15 H140 V25 H150 V50 H165 V45 H175 V30 H180 V18 H185 V30 H190 V45 H200 V50 H215 V40 H225 V28 H230 V15 H235 V8 H240 V15 H245 V28 H250 V40 H260 V50 H275 V35 H290 V50 H305 V42 H315 V30 H320 V22 H325 V30 H330 V42 H340 V50 H355 V38 H365 V25 H375 V50 H390 V45 H400 V32 H405 V20 H410 V32 H415 V45 H425 V50 H440 V40 H450 V50 H465 V45 H480 V80 Z"
              fill="rgba(255,255,255,0.4)"
            />
          </svg>
        </div>
      </div>

      {/* ===== RIGHT / MOBILE COLUMN (FORM CONTAINER) ===== */}
      <div className="w-full lg:w-1/2 xl:w-[48%] flex flex-col justify-between min-h-dvh bg-white relative">
        {/* Mobile top gradient */}
        <div className="relative h-[38vh] min-h-[260px] shrink-0 bg-gradient-to-br from-[#2563eb] via-[#3b82f6] to-[#1d4ed8] overflow-hidden lg:hidden">
          <div className="relative z-10 flex flex-col items-center justify-center h-full px-6 text-center text-white">
            <div className="w-20 h-20 rounded-2xl bg-white/15 backdrop-blur-md flex items-center justify-center border border-white/20 shadow-xl mb-4">
              <PiScanSmiley className="w-11 h-11 text-white" />
            </div>
            <h1 className="text-2xl font-extrabold text-white tracking-wider font-heading uppercase">
              {t("loginTitle")}
            </h1>
          </div>
        </div>

        {/* Center Form Section */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="flex-1 flex flex-col justify-center px-6 sm:px-12 md:px-16 lg:px-14 xl:px-20 py-8 lg:py-12 max-w-md mx-auto w-full"
        >
          {is2FA ? (
            /* ===== 2FA OTP CHALLENGE FORM ===== */
            <motion.form
              key="2fa-form"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.3 }}
              onSubmit={handleVerify2FA}
              className="space-y-6"
            >
              <div className="text-center mb-6">
                <div className="w-14 h-14 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center mx-auto mb-3 border border-blue-100 shadow-sm">
                  <PiShieldCheck className="w-8 h-8" />
                </div>
                <h2 className="text-2xl font-bold text-slate-900 font-heading">
                  {t("twoFactorTitle") || "Xác thực 2 bước"}
                </h2>
                <p className="text-xs text-slate-500 mt-2 max-w-xs mx-auto leading-relaxed">
                  {t("twoFactorSubtitle") || "Vui lòng nhập mã OTP 6 chữ số đã được gửi đến email:"}{" "}
                  <span className="font-semibold text-slate-800 block mt-0.5">
                    {twoFactorData?.maskedEmail}
                  </span>
                </p>
              </div>

              <div>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  autoFocus
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                  placeholder="••••••"
                  className="w-full text-center py-4 tracking-[0.5em] font-mono text-3xl font-extrabold bg-slate-50/70 border border-slate-200 rounded-2xl text-slate-900 focus:outline-none focus:ring-4 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white transition-all shadow-inner"
                />
              </div>

              <button
                type="submit"
                disabled={isVerifying2FA || otp.length !== 6}
                className="w-full relative py-3.5 sm:py-4 bg-gradient-to-r from-[#2563eb] to-[#1e3a8a] text-white font-bold rounded-2xl shadow-lg hover:shadow-xl active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-300 text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                {isVerifying2FA ? (
                  <motion.div
                    className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full"
                    animate={{ rotate: 360 }}
                    transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                  />
                ) : (
                  <span>{t("verifyOtpButton") || "Xác nhận đăng nhập"}</span>
                )}
              </button>

              <div className="flex items-center justify-between text-xs pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIs2FA(false);
                    setOtp("");
                  }}
                  className="flex items-center gap-1.5 text-slate-500 hover:text-slate-800 transition-colors font-medium cursor-pointer"
                >
                  <PiArrowLeft className="w-3.5 h-3.5" />
                  <span>{t("backToLogin") || "Quay lại"}</span>
                </button>

                <button
                  type="button"
                  disabled={cooldownSeconds > 0 || isResending2FA}
                  onClick={handleResend2FA}
                  className="text-blue-600 hover:text-blue-700 font-semibold disabled:text-slate-400 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  {cooldownSeconds > 0
                    ? `Gửi lại sau ${cooldownSeconds}s`
                    : t("resendOtp") || "Gửi lại mã"}
                </button>
              </div>
            </motion.form>
          ) : (
            /* ===== STANDARD USERNAME / PASSWORD FORM ===== */
            <>
              {/* Form title */}
              <div className="mb-7 hidden lg:block">
                <h2 className="text-2xl xl:text-3xl font-bold text-slate-900 tracking-tight font-heading">
                  {t("desktopWelcome")}
                </h2>
                <p className="text-xs text-slate-500 mt-1">{t("desktopInstruction")}</p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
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
                      <PiUser
                        className={`w-5 h-5 transition-colors duration-200 ${
                          errors.username ? "text-red-500" : "text-gray-400 group-focus-within:text-blue-500"
                        }`}
                      />
                    </div>
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => {
                        setUsername(e.target.value);
                        if (errors.username) setErrors((prev) => ({ ...prev, username: undefined }));
                      }}
                      placeholder={t("usernamePlaceholder")}
                      className={`w-full pl-12 pr-4 py-3.5 bg-slate-50/70 backdrop-blur-sm border rounded-2xl text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-4 focus:bg-white transition-all duration-300 text-sm shadow-inner hover:bg-slate-50 ${
                        errors.username
                          ? "border-red-500 focus:ring-red-500/20 focus:border-red-500"
                          : "border-slate-200 focus:ring-blue-500/20 focus:border-blue-500 hover:border-slate-300"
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
                      <PiLock
                        className={`w-5 h-5 transition-colors duration-200 ${
                          errors.password ? "text-red-500" : "text-gray-400 group-focus-within:text-blue-500"
                        }`}
                      />
                    </div>
                    <input
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
                      }}
                      placeholder={t("passwordPlaceholder")}
                      className={`w-full pl-12 pr-12 py-3.5 bg-slate-50/70 backdrop-blur-sm border rounded-2xl text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-4 focus:bg-white transition-all duration-300 text-sm shadow-inner hover:bg-slate-50 ${
                        errors.password
                          ? "border-red-500 focus:ring-red-500/20 focus:border-red-500"
                          : "border-slate-200 focus:ring-blue-500/20 focus:border-blue-500 hover:border-slate-300"
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute inset-y-0 right-0 pr-4 flex items-center text-gray-400 hover:text-blue-500 transition-colors duration-200 cursor-pointer"
                    >
                      {showPassword ? <PiEyeSlash className="w-5 h-5" /> : <PiEye className="w-5 h-5" />}
                    </button>
                  </div>
                  {errors.password && (
                    <p className="mt-1.5 text-xs text-red-500 font-medium pl-1">{errors.password}</p>
                  )}
                </motion.div>

                {/* Remember / Forgot password */}
                <div className="flex items-center justify-between pt-1">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="w-4 h-4 rounded-md border-gray-300 text-blue-600 focus:ring-blue-500/30 accent-blue-600 cursor-pointer"
                    />
                    <span className="text-sm text-gray-600">{t("rememberMe")}</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => router.push("/forgot-password")}
                    className="text-sm text-blue-600 hover:text-blue-700 font-medium transition-colors duration-200 cursor-pointer"
                  >
                    {t("forgotPassword")}
                  </button>
                </div>

                {/* Login Button */}
                <div className="pt-1">
                  <button
                    type="submit"
                    disabled={isPending || isGoogleApiLoading}
                    className="w-full relative py-3.5 sm:py-4 bg-gradient-to-r from-[#2563eb] to-[#1e3a8a] text-white font-bold rounded-2xl shadow-[0_8px_30px_rgb(37,99,235,0.3)] hover:shadow-[0_8px_40px_rgb(37,99,235,0.5)] active:scale-[0.98] disabled:opacity-80 disabled:cursor-not-allowed transition-all duration-300 text-sm flex items-center justify-center gap-2 overflow-hidden group cursor-pointer"
                  >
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
                </div>

                {/* Divider */}
                <div className="flex items-center gap-3 py-1">
                  <div className="flex-1 h-px bg-gray-200" />
                  <span className="text-xs text-gray-400 whitespace-nowrap">{t("orLoginWith")}</span>
                  <div className="flex-1 h-px bg-gray-200" />
                </div>

                {/* Google Login Button */}
                <div>
                  <button
                    type="button"
                    onClick={() => loginWithGoogle()}
                    disabled={isPending || isGoogleApiLoading}
                    className="w-full py-3 sm:py-3.5 bg-white border border-gray-200 hover:border-gray-300 text-gray-700 font-medium rounded-2xl shadow-xs hover:shadow-sm active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed transition-all duration-200 text-sm flex items-center justify-center gap-2 cursor-pointer"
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
                </div>
              </form>
            </>
          )}
        </motion.div>

        {/* Desktop subtle footer */}
        <div className="hidden lg:block text-center text-xs text-slate-400 py-6 select-none">
          Smart Attendance System © 2026
        </div>
      </div>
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
