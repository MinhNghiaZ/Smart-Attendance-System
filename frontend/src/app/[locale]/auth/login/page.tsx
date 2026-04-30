'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/routing';
import { MdLock, MdEmail, MdVisibility, MdVisibilityOff } from 'react-icons/md';
import Button from '@/components/ui/button';
import type { UserRole } from '@/types/auth';
import GlobalControls from '@/components/common/GlobalControls';

export default function LoginPage() {
  const t = useTranslations('auth');
  const router = useRouter();
  const [email, setEmail] = useState('admin@eiu.edu.vn');
  const [password, setPassword] = useState('password');
  const [role, setRole] = useState<UserRole>('admin');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    // Mock login delay
    await new Promise((r) => setTimeout(r, 800));

    // Store mock session
    localStorage.setItem(
      'auth_user',
      JSON.stringify({ email, role, name: `User ${role}` })
    );

    // Redirect based on role
    const redirectMap: Record<UserRole, string> = {
      admin: '/admin/dashboard',
      teacher: '/teacher/dashboard',
      student: '/student',
    };

    router.push(redirectMap[role] as `/${string}`);
    setIsLoading(false);
  };

  return (
    <div 
      className="relative flex min-h-screen w-full items-center justify-center bg-cover bg-center bg-no-repeat"
      style={{ backgroundImage: "url('/images/EIU_Background.png')" }}
    >
      {/* Dark overlay for better contrast on background */}
      <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px] dark:bg-black/60"></div>
      
      {/* Global Controls (Theme/Language) */}
      <div className="absolute right-4 top-4 z-10 md:right-8 md:top-8">
        <GlobalControls />
      </div>

      <div className="relative z-10 w-full max-w-[420px] px-4">
        {/* Logo / Brand */}
        <div className="mb-10 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-500 shadow-lg shadow-brand-500/30">
            <MdLock className="h-8 w-8 text-white" />
          </div>
          <h1 className="text-3xl font-bold text-white drop-shadow-md">
            {t('loginTitle')}
          </h1>
          <p className="mt-2 text-sm text-gray-100 drop-shadow-sm">
            {t('loginSubtitle')}
          </p>
        </div>

        {/* Login Form */}
        <div className="rounded-[20px] bg-white/95 p-8 shadow-[14px_17px_40px_4px_rgba(0,0,0,0.15)] backdrop-blur-md dark:bg-navy-800/95 dark:shadow-none border border-white/20">
          <form onSubmit={handleLogin} className="space-y-5">
            {/* Role Selection */}
            <div>
              <label className="mb-2 block text-sm font-medium text-navy-700 dark:text-white">
                {t('selectRole')}
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['admin', 'teacher', 'student'] as UserRole[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRole(r)}
                    className={`rounded-xl px-3 py-2.5 text-xs font-semibold transition-all ${
                      role === r
                        ? 'bg-brand-500 text-white shadow-lg shadow-brand-500/30'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-navy-700 dark:text-gray-300 dark:hover:bg-navy-600'
                    }`}
                  >
                    {t(
                      r === 'admin'
                        ? 'roleAdmin'
                        : r === 'teacher'
                          ? 'roleTeacher'
                          : 'roleStudent'
                    )}
                  </button>
                ))}
              </div>
            </div>

            {/* Email */}
            <div>
              <label className="mb-2 block text-sm font-medium text-navy-700 dark:text-white">
                {t('email')}
              </label>
              <div className="relative">
                <MdEmail className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-gray-200 bg-transparent py-3 pl-10 pr-4 text-sm text-navy-700 outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500 dark:border-navy-600 dark:text-white dark:focus:border-brand-400"
                  placeholder="email@eiu.edu.vn"
                  required
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <label className="mb-2 block text-sm font-medium text-navy-700 dark:text-white">
                {t('password')}
              </label>
              <div className="relative">
                <MdLock className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-gray-200 bg-transparent py-3 pl-10 pr-12 text-sm text-navy-700 outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500 dark:border-navy-600 dark:text-white dark:focus:border-brand-400"
                  placeholder="••••••••"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                >
                  {showPassword ? (
                    <MdVisibilityOff className="h-5 w-5" />
                  ) : (
                    <MdVisibility className="h-5 w-5" />
                  )}
                </button>
              </div>
            </div>

            {/* Remember me & Forgot */}
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
                <input
                  type="checkbox"
                  defaultChecked
                  className="h-4 w-4 rounded border-gray-300 text-brand-500 focus:ring-brand-500"
                />
                {t('rememberMe')}
              </label>
              <a
                href="#"
                className="text-sm font-medium text-brand-500 hover:text-brand-600"
              >
                {t('forgotPassword')}
              </a>
            </div>

            {/* Submit */}
            <Button
              type="submit"
              size="lg"
              className="w-full"
              disabled={isLoading}
            >
              {isLoading ? (
                <span className="flex items-center gap-2">
                  <svg
                    className="h-4 w-4 animate-spin"
                    viewBox="0 0 24 24"
                    fill="none"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    />
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                    />
                  </svg>
                  Loading...
                </span>
              ) : (
                t('login')
              )}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
