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
  PiArrowLeft,
  PiArrowRight,
  PiKey,
} from "react-icons/pi";
import toast from "react-hot-toast";
import { useLanguage } from "@/context/LanguageContext";
import { useTranslations, useLocale } from "next-intl";
import { useForgotPassword, useResetPassword } from "@/lib/api/hooks/auth";

export default function ForgotPasswordPage() {
  const router = useRouter();
  const { setLanguage } = useLanguage();
  const t = useTranslations("Login");
  const language = useLocale();

  // Step 1 vs Step 2
  const [step, setStep] = useState<1 | 2>(1);
  const [identifier, setIdentifier] = useState("");
  const [tempToken, setTempToken] = useState("");
  const [maskedEmail, setMaskedEmail] = useState("");

  // Step 2 Form
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  const { mutate: forgotPassword, isPending: isSendingForgot } = useForgotPassword();
  const { mutate: resetPassword, isPending: isResetting } = useResetPassword();

  // Khôi phục cooldown và phiên nhập OTP nếu người dùng vô tình reload hoặc chuyển trang
  useEffect(() => {
    try {
      const savedCooldownEnd = sessionStorage.getItem("pwd_reset_cooldown_end");
      const savedIdentifier = sessionStorage.getItem("pwd_reset_identifier");
      const savedTempToken = sessionStorage.getItem("pwd_reset_temp_token");
      const savedMaskedEmail = sessionStorage.getItem("pwd_reset_masked_email");

      if (savedCooldownEnd) {
        const remaining = Math.ceil((parseInt(savedCooldownEnd, 10) - Date.now()) / 1000);
        if (remaining > 0) {
          setCooldown(remaining);
          if (savedIdentifier) setIdentifier(savedIdentifier);
          if (savedTempToken) {
            setTempToken(savedTempToken);
            if (savedMaskedEmail) setMaskedEmail(savedMaskedEmail);
            setStep(2);
          }
        } else {
          sessionStorage.removeItem("pwd_reset_cooldown_end");
        }
      }
    } catch {
      // Bỏ qua lỗi sessionStorage
    }
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const saveCooldownState = (seconds = 120, token?: string, masked?: string) => {
    setCooldown(seconds);
    try {
      sessionStorage.setItem("pwd_reset_cooldown_end", (Date.now() + seconds * 1000).toString());
      sessionStorage.setItem("pwd_reset_identifier", identifier.trim());
      if (token) sessionStorage.setItem("pwd_reset_temp_token", token);
      if (masked) sessionStorage.setItem("pwd_reset_masked_email", masked);
    } catch {}
  };

  const handleStep1Submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (cooldown > 0) {
      toast.error(language === "en" ? `Please wait ${cooldown}s before requesting a new code.` : `Vui lòng đợi ${cooldown}s trước khi yêu cầu mã mới.`);
      return;
    }
    if (!identifier.trim()) {
      toast.error(t("loginFieldsRequired") || "Vui lòng nhập email hoặc MSSV.");
      return;
    }

    forgotPassword(
      { identifier: identifier.trim() },
      {
        onSuccess: (res: any) => {
          toast.success(res?.message || t("otpSent") || "Mã xác thực đã được gửi về email của bạn.");
          const cooldownSec = res?.cooldownSeconds ?? 120;
          if (res?.tempToken) {
            setTempToken(res.tempToken);
            setMaskedEmail(res.maskedEmail || "");
            saveCooldownState(cooldownSec, res.tempToken, res.maskedEmail || "");
            setStep(2);
          } else {
            saveCooldownState(cooldownSec);
            setStep(2);
          }
        },
        onError: (err: any) => {
          toast.error(err?.response?.data?.message || err?.message || (language === "en" ? "An error occurred" : "Có lỗi xảy ra"));
        },
      }
    );
  };

  const handleResendForgot = () => {
    if (cooldown > 0 || isSendingForgot) return;
    forgotPassword(
      { identifier: identifier.trim() },
      {
        onSuccess: (res: any) => {
          toast.success(res?.message || t("otpSent") || "Mã xác thực đã được gửi về email của bạn.");
          const cooldownSec = res?.cooldownSeconds ?? 120;
          if (res?.tempToken) {
            setTempToken(res.tempToken);
          }
          saveCooldownState(cooldownSec, res?.tempToken);
        },
        onError: (err: any) => {
          toast.error(err?.response?.data?.message || err?.message || (language === "en" ? "An error occurred" : "Có lỗi xảy ra"));
        },
      }
    );
  };

  const handleStep2Submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!otp || otp.trim().length !== 6) {
      toast.error(t("invalidOtp") || "Vui lòng nhập đủ 6 chữ số OTP.");
      return;
    }

    if (!newPassword || newPassword.length < 8) {
      toast.error(t("newPasswordPlaceholder") || "Mật khẩu mới tối thiểu 8 ký tự.");
      return;
    }

    if (newPassword !== confirmPassword) {
      toast.error(t("passwordMismatch") || "Mật khẩu xác nhận không khớp.");
      return;
    }

    resetPassword(
      {
        tempToken,
        otp: otp.trim(),
        newPassword,
      },
      {
        onSuccess: (res: any) => {
          toast.success(res?.message || t("resetPasswordSuccess") || "Đặt lại mật khẩu thành công.");
          router.push("/login");
        },
        onError: (err: any) => {
          toast.error(err?.response?.data?.message || err?.message || (language === "en" ? "Invalid OTP code" : "Mã OTP không chính xác"));
        },
      }
    );
  };

  return (
    <div className="min-h-dvh flex flex-col lg:flex-row bg-slate-50 relative selection:bg-blue-600 selection:text-white">
      {/* ===== LANGUAGE SWITCHER ===== */}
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
        <div className="relative z-10 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white/15 backdrop-blur-md flex items-center justify-center border border-white/20 shadow-inner">
            <PiScanSmiley className="w-6 h-6 text-white" />
          </div>
          <div>
            <span className="font-heading font-bold text-lg tracking-wider text-white">Smart Attendance</span>
            <p className="text-[11px] text-white/70 font-medium tracking-wide">Enterprise Solution</p>
          </div>
        </div>

        <div className="relative z-10 flex flex-col items-center justify-center text-center my-auto py-10">
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 200, damping: 15 }}
            className="relative mb-8"
          >
            <div className="w-28 h-28 xl:w-32 xl:h-32 rounded-3xl bg-white/15 backdrop-blur-md flex items-center justify-center border border-white/20 shadow-2xl shadow-blue-950/40">
              <PiKey className="w-16 h-16 xl:w-20 xl:h-20 text-white" />
            </div>
            <div className="absolute -bottom-2 -right-2 w-10 h-10 xl:w-11 xl:h-11 rounded-2xl bg-emerald-500 flex items-center justify-center shadow-lg border-2 border-white/30">
              <PiShieldCheck className="w-6 h-6 xl:w-7 xl:h-7 text-white" />
            </div>
          </motion.div>

          <h1 className="text-4xl xl:text-5xl font-extrabold text-white tracking-wider font-heading uppercase">
            {t("forgotPasswordTitle") || "Khôi phục mật khẩu"}
          </h1>
          <p className="text-sm text-white/80 mt-3 max-w-sm">
            {t("resetEmailHelp")}
          </p>
        </div>

        <div className="text-center text-xs text-white/60 py-2">
          © 2026 Eastern International University
        </div>
      </div>

      {/* ===== RIGHT / MOBILE COLUMN (FORM CONTAINER) ===== */}
      <div className="w-full lg:w-1/2 xl:w-[48%] flex flex-col justify-between min-h-dvh bg-white relative">
        <div className="flex-1 flex flex-col justify-center px-6 sm:px-12 md:px-16 lg:px-14 xl:px-20 py-12 max-w-md mx-auto w-full">
          {step === 1 ? (
            /* ===== STEP 1: ENTER EMAIL OR USERNAME ===== */
            <motion.div
              key="step-1"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
            >
              <div className="mb-8">
                <button
                  type="button"
                  onClick={() => router.push("/login")}
                  className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800 transition-colors font-semibold mb-6 cursor-pointer"
                >
                  <PiArrowLeft className="w-4 h-4" />
                  <span>{t("backToLogin") || "Quay lại đăng nhập"}</span>
                </button>

                <h2 className="text-2xl font-bold text-slate-900 font-heading">
                  {t("forgotPasswordTitle") || "Khôi phục mật khẩu"}
                </h2>
                <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                  {t("forgotPasswordSubtitle") ||
                    "Nhập email hoặc MSSV/Tên đăng nhập để nhận mã xác thực đặt lại mật khẩu."}
                </p>
              </div>

              <form onSubmit={handleStep1Submit} className="space-y-5">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">
                    {t("identifierLabel") || "Email hoặc Tên đăng nhập"}
                  </label>
                  <div className="relative group">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none z-10 text-gray-400 group-focus-within:text-blue-500">
                      <PiUser className="w-5 h-5" />
                    </div>
                    <input
                      type="text"
                      autoFocus
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder={t("identifierPlaceholder") || "VD: student1@eiu.edu.vn hoặc MSSV"}
                      className="w-full pl-12 pr-4 py-3.5 bg-slate-50/70 border border-slate-200 rounded-2xl text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-4 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white transition-all text-sm shadow-inner"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSendingForgot || !identifier.trim()}
                  className="w-full py-3.5 sm:py-4 bg-gradient-to-r from-[#2563eb] to-[#1e3a8a] text-white font-bold rounded-2xl shadow-lg hover:shadow-xl active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-300 text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isSendingForgot ? (
                    <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : cooldown > 0 ? (
                    <span>{language === "en" ? `Resend in ${cooldown}s` : `Gửi lại sau ${cooldown}s`}</span>
                  ) : (
                    <>
                      <span>{t("sendResetOtpButton") || "Gửi mã xác thực"}</span>
                      <PiArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            </motion.div>
          ) : (
            /* ===== STEP 2: VERIFY OTP & ENTER NEW PASSWORD ===== */
            <motion.div
              key="step-2"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.3 }}
            >
              <div className="mb-6">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800 transition-colors font-semibold mb-4 cursor-pointer"
                >
                  <PiArrowLeft className="w-4 h-4" />
                  <span>{language === "en" ? "Change account" : "Đổi tài khoản khác"}</span>
                </button>

                <h2 className="text-2xl font-bold text-slate-900 font-heading">
                  {t("resetPasswordTitle") || "Đặt lại mật khẩu"}
                </h2>
                <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                  {t("resetPasswordSubtitle") ||
                    "Nhập mã OTP đã nhận và thiết lập mật khẩu mới."}{" "}
                  {maskedEmail && (
                    <span className="font-semibold text-slate-800 block mt-0.5">
                      {maskedEmail}
                    </span>
                  )}
                </p>
              </div>

              <form onSubmit={handleStep2Submit} className="space-y-4">
                {/* OTP Input */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                    {language === "en" ? "Verification Code (6-digit OTP)" : "Mã xác thực OTP (6 số)"}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    autoFocus
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                    placeholder="••••••"
                    className="w-full text-center py-3.5 tracking-[0.4em] font-mono text-2xl font-bold bg-slate-50/70 border border-slate-200 rounded-2xl text-slate-900 focus:outline-none focus:ring-4 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white transition-all shadow-inner"
                  />
                </div>

                {/* New Password */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">
                    {t("newPasswordLabel") || "Mật khẩu mới"}
                  </label>
                  <div className="relative group">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none z-10 text-gray-400 group-focus-within:text-blue-500">
                      <PiLock className="w-5 h-5" />
                    </div>
                    <input
                      type={showPassword ? "text" : "password"}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder={t("newPasswordPlaceholder") || "Tối thiểu 8 ký tự"}
                      className="w-full pl-12 pr-12 py-3.5 bg-slate-50/70 border border-slate-200 rounded-2xl text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-4 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white transition-all text-sm shadow-inner"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute inset-y-0 right-0 pr-4 flex items-center text-gray-400 hover:text-blue-500 transition-colors cursor-pointer"
                    >
                      {showPassword ? <PiEyeSlash className="w-5 h-5" /> : <PiEye className="w-5 h-5" />}
                    </button>
                  </div>
                </div>

                {/* Confirm Password */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">
                    {t("confirmPasswordLabel") || "Xác nhận mật khẩu mới"}
                  </label>
                  <div className="relative group">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none z-10 text-gray-400 group-focus-within:text-blue-500">
                      <PiLock className="w-5 h-5" />
                    </div>
                    <input
                      type={showPassword ? "text" : "password"}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder={t("confirmPasswordPlaceholder") || "Nhập lại mật khẩu mới"}
                      className="w-full pl-12 pr-12 py-3.5 bg-slate-50/70 border border-slate-200 rounded-2xl text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-4 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white transition-all text-sm shadow-inner"
                    />
                  </div>
                </div>

                {/* Submit button */}
                <button
                  type="submit"
                  disabled={isResetting || otp.length !== 6 || !newPassword}
                  className="w-full py-3.5 sm:py-4 bg-gradient-to-r from-[#2563eb] to-[#1e3a8a] text-white font-bold rounded-2xl shadow-lg hover:shadow-xl active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-300 text-sm flex items-center justify-center gap-2 cursor-pointer mt-2"
                >
                  {isResetting ? (
                    <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <span>{t("resetPasswordButton") || "Cập nhật mật khẩu"}</span>
                  )}
                </button>

                {/* Resend button */}
                <div className="text-center pt-2">
                  <button
                    type="button"
                    disabled={cooldown > 0 || isSendingForgot}
                    onClick={handleResendForgot}
                    className="text-xs text-blue-600 hover:text-blue-700 font-semibold disabled:text-slate-400 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    {cooldown > 0
                      ? (language === "en" ? `Resend code in ${cooldown}s` : `Gửi lại mã sau ${cooldown}s`)
                      : (language === "en" ? "Didn't receive a code? Resend" : "Chưa nhận được mã? Gửi lại")}
                  </button>
                </div>
              </form>
            </motion.div>
          )}
        </div>

        <div className="text-center text-xs text-slate-400 py-6 select-none">
          Smart Attendance System © 2026
        </div>
      </div>
    </div>
  );
}
