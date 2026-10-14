"use client";
import { useState } from 'react';
import Link from 'next/link';
import { 
  PiLock, 
  PiUser, 
  PiEnvelope, 
  PiIdentificationCard, 
  PiScan, 
  PiCheckCircle, 
  PiWarningCircle,
  PiEye, 
  PiEyeSlash, 
  PiSignOut,
  PiSpinnerGap,
  PiCaretRight
} from 'react-icons/pi';
import { useTranslations } from 'next-intl';
import toast from 'react-hot-toast';
import { useCurrentUser, useChangePassword, useLogout } from '@/lib/api/hooks/auth';
import MobileHeader from '@/components/layout/student/MobileHeader';

export default function StudentSettingsPage() {
  const t = useTranslations('Student.SettingsPage');
  const tCommon = useTranslations('Common');

  const { data: user, isLoading: isLoadingUser } = useCurrentUser();
  const changePasswordMutation = useChangePassword();
  const logoutMutation = useLogout();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  const [showCurrentPass, setShowCurrentPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);

  const isFaceRegistered = Boolean(user?.hasFaceRegistered ?? true);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!currentPassword || !newPassword || !confirmNewPassword) {
      toast.error(t('fillAllFields'));
      return;
    }

    if (newPassword.length < 8) {
      toast.error(t('passwordMinLength'));
      return;
    }

    if (newPassword !== confirmNewPassword) {
      toast.error(t('passwordMismatch'));
      return;
    }

    try {
      await changePasswordMutation.mutateAsync({
        currentPassword,
        newPassword,
      });

      toast.success(t('passwordUpdated'));
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
    } catch (err: any) {
      const msg = err.response?.data?.message;
      if (typeof msg === 'string') {
        toast.error(msg);
      } else {
        toast.error(t('updateError'));
      }
    }
  };

  const handleLogout = () => {
    if (window.confirm(t('logoutConfirm'))) {
      logoutMutation.mutate();
    }
  };

  return (
    <div className="min-h-dvh bg-surface-bg pb-28 text-text-primary transition-colors duration-200">
      <MobileHeader title={t('title')} showBack={false} />

      <div className="max-w-[480px] mx-auto px-4 py-4 space-y-4">
        {/* Profile Card */}
        <div className="bg-white dark:bg-surface-card rounded-2xl border border-gray-100 dark:border-surface-border p-4 shadow-sm space-y-3.5">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 text-white font-bold text-lg flex items-center justify-center shadow-sm shrink-0">
              {user?.fullName ? user.fullName.charAt(0).toUpperCase() : 'S'}
            </div>
            <div className="flex-1 min-w-0">
              <h2 className="font-heading font-bold text-sm text-text-primary truncate">
                {isLoadingUser ? (
                  <div className="h-4 w-32 bg-gray-200 dark:bg-surface-border animate-pulse rounded"></div>
                ) : (
                  user?.fullName || tCommon('student')
                )}
              </h2>
              <p className="text-xs text-text-muted truncate">
                {user?.email || '—'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-1 border-t border-gray-100 dark:border-surface-border">
            <div className="bg-gray-50 dark:bg-surface-bg p-2.5 rounded-xl border border-gray-100 dark:border-surface-border">
              <div className="flex items-center gap-1.5 text-[10px] uppercase font-semibold text-text-muted">
                <PiIdentificationCard size={14} className="text-emerald-500" />
                {t('studentId')}
              </div>
              <p className="text-xs font-bold text-text-primary mt-0.5 truncate">
                {user?.studentId || (user as any)?.username || '—'}
              </p>
            </div>

            <div className="bg-gray-50 dark:bg-surface-bg p-2.5 rounded-xl border border-gray-100 dark:border-surface-border">
              <div className="flex items-center gap-1.5 text-[10px] uppercase font-semibold text-text-muted">
                <PiScan size={14} className="text-emerald-500" />
                {t('faceBiometric')}
              </div>
              <div className="flex items-center gap-1 mt-0.5">
                {isFaceRegistered ? (
                  <>
                    <PiCheckCircle size={13} className="text-emerald-500" />
                    <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">{t('registered')}</span>
                  </>
                ) : (
                  <Link href="/student/face-register" className="flex items-center gap-1 text-[11px] font-semibold text-amber-500 hover:underline">
                    <PiWarningCircle size={13} />
                    <span>{t('notRegistered')}</span>
                    <PiCaretRight size={10} />
                  </Link>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Change Password Card */}
        <div className="bg-white dark:bg-surface-card rounded-2xl border border-gray-100 dark:border-surface-border p-4 shadow-sm space-y-3.5">
          <h3 className="font-heading text-xs font-bold text-text-primary flex items-center gap-2">
            <PiLock size={16} className="text-emerald-500" />
            {t('changePassword')}
          </h3>

          <form onSubmit={handlePasswordSubmit} className="space-y-3">
            <div>
              <label className="block text-[11px] font-semibold text-text-primary mb-1">
                {t('currentPassword')}
              </label>
              <div className="relative">
                <input
                  type={showCurrentPass ? "text" : "password"}
                  placeholder={t('currentPassPlaceholder')}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full pl-3 pr-9 py-2 rounded-xl border border-gray-200 dark:border-surface-border bg-gray-50 dark:bg-surface-input text-text-primary text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 trans-all placeholder:text-text-muted"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPass(!showCurrentPass)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary p-1 cursor-pointer"
                >
                  {showCurrentPass ? <PiEyeSlash size={15} /> : <PiEye size={15} />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-text-primary mb-1">
                {t('newPassword')}
              </label>
              <div className="relative">
                <input
                  type={showNewPass ? "text" : "password"}
                  placeholder={t('newPassPlaceholder')}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full pl-3 pr-9 py-2 rounded-xl border border-gray-200 dark:border-surface-border bg-gray-50 dark:bg-surface-input text-text-primary text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 trans-all placeholder:text-text-muted"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPass(!showNewPass)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary p-1 cursor-pointer"
                >
                  {showNewPass ? <PiEyeSlash size={15} /> : <PiEye size={15} />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-text-primary mb-1">
                {t('confirmNewPassword')}
              </label>
              <div className="relative">
                <input
                  type={showConfirmPass ? "text" : "password"}
                  placeholder={t('confirmPassPlaceholder')}
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  className="w-full pl-3 pr-9 py-2 rounded-xl border border-gray-200 dark:border-surface-border bg-gray-50 dark:bg-surface-input text-text-primary text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 trans-all placeholder:text-text-muted"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPass(!showConfirmPass)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary p-1 cursor-pointer"
                >
                  {showConfirmPass ? <PiEyeSlash size={15} /> : <PiEye size={15} />}
                </button>
              </div>
            </div>

            <div className="pt-1">
              <button
                type="submit"
                disabled={changePasswordMutation.isPending}
                className="w-full py-2.5 rounded-xl text-white text-xs font-bold trans-all hover:bg-blue-700 active:scale-[0.98] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed bg-blue-600 shadow-md shadow-blue-500/20"
              >
                {changePasswordMutation.isPending && <PiSpinnerGap className="animate-spin" size={15} />}
                {changePasswordMutation.isPending ? t('updating') : t('updatePassword')}
              </button>
            </div>
          </form>
        </div>

        {/* Logout Button */}
        <div className="pt-2">
          <button
            type="button"
            onClick={handleLogout}
            disabled={logoutMutation.isPending}
            className="w-full py-2.5 px-4 rounded-xl border border-rose-200 dark:border-rose-900/40 bg-rose-50/50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center justify-center gap-2 hover:bg-rose-100/60 dark:hover:bg-rose-950/40 trans-all cursor-pointer"
          >
            {logoutMutation.isPending ? (
              <PiSpinnerGap className="animate-spin" size={16} />
            ) : (
              <PiSignOut size={16} />
            )}
            {t('logout')}
          </button>
        </div>
      </div>
    </div>
  );
}
