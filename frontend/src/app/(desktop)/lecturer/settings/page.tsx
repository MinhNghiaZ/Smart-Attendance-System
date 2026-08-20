"use client";
import { useState } from 'react';
import { 
  PiLock, 
  PiUser, 
  PiEnvelope, 
  PiShieldCheck, 
  PiChalkboardTeacher, 
  PiEye, 
  PiEyeSlash, 
  PiSpinnerGap
} from 'react-icons/pi';
import { useTranslations } from 'next-intl';
import toast from 'react-hot-toast';
import { useCurrentUser, useChangePassword } from '@/lib/api/hooks/auth';
import { useClasses } from '@/lib/api/hooks/classes';

export default function LecturerSettingsPage() {
  const t = useTranslations('Lecturer.SettingsPage');

  const { data: user, isLoading: isLoadingUser } = useCurrentUser();
  const { data: classesData, isLoading: isLoadingClasses } = useClasses(1, 100);
  const changePasswordMutation = useChangePassword();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  const [showCurrentPass, setShowCurrentPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);

  const assignedClassesCount = classesData?.meta?.total ?? classesData?.data?.length ?? 0;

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

  return (
    <div className="max-w-5xl mx-auto w-full space-y-4">
      {/* Page Header */}
      <div className="flex flex-col gap-0.5 animate-fade-in-up">
        <h1 className="font-heading text-2xl font-bold text-text-primary tracking-tight">
          {t('title')}
        </h1>
        <p className="text-text-muted text-xs">
          {t('subtitle')}
        </p>
      </div>

      {/* 2-Column Balanced Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start animate-fade-in-up">
        {/* Left Column: Account Info */}
        <div className="bg-surface-card rounded-2xl border border-surface-border p-5 trans-color shadow-sm space-y-4">
          <h2 className="font-heading text-sm font-bold text-text-primary flex items-center gap-2">
            <PiUser size={18} className="text-amber-500" />
            {t('accountInfo')}
          </h2>
          
          <div className="space-y-3.5">
            <div>
              <label className="text-[10px] uppercase tracking-wider font-semibold text-text-muted">{t('fullName')}</label>
              <div className="mt-1 px-3.5 py-2.5 rounded-xl bg-surface-bg border border-surface-border text-xs text-text-primary font-medium">
                {isLoadingUser ? (
                  <div className="h-4 w-32 bg-surface-border animate-pulse rounded"></div>
                ) : (
                  user?.fullName || '—'
                )}
              </div>
            </div>

            <div>
              <label className="text-[10px] uppercase tracking-wider font-semibold text-text-muted">Email</label>
              <div className="mt-1 px-3.5 py-2.5 rounded-xl bg-surface-bg border border-surface-border text-xs text-text-primary font-medium flex items-center gap-2">
                <PiEnvelope size={14} className="text-text-muted shrink-0" />
                <span className="truncate">
                  {isLoadingUser ? (
                    <div className="h-4 w-40 bg-surface-border animate-pulse rounded"></div>
                  ) : (
                    user?.email || '—'
                  )}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] uppercase tracking-wider font-semibold text-text-muted">{t('role')}</label>
                <div className="mt-1 px-3 py-2.5 rounded-xl bg-surface-bg border border-surface-border text-xs font-medium flex items-center gap-1.5">
                  <PiShieldCheck size={14} className="text-amber-500 shrink-0" />
                  <span className="text-amber-600 font-semibold truncate">{t('lecturerRole')}</span>
                </div>
              </div>

              <div>
                <label className="text-[10px] uppercase tracking-wider font-semibold text-text-muted">{t('assignedClasses')}</label>
                <div className="mt-1 px-3 py-2.5 rounded-xl bg-surface-bg border border-surface-border text-xs text-text-primary font-medium flex items-center gap-1.5">
                  <PiChalkboardTeacher size={14} className="text-text-muted shrink-0" />
                  {isLoadingClasses ? (
                    <div className="h-4 w-12 bg-surface-border animate-pulse rounded"></div>
                  ) : (
                    <span>{assignedClassesCount} {t('classesCount')}</span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Change Password */}
        <div className="bg-surface-card rounded-2xl border border-surface-border p-5 trans-color shadow-sm space-y-4">
          <h2 className="font-heading text-sm font-bold text-text-primary flex items-center gap-2">
            <PiLock size={18} className="text-amber-500" />
            {t('changePassword')}
          </h2>

          <form onSubmit={handlePasswordSubmit} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-text-primary mb-1">
                {t('currentPassword')}
              </label>
              <div className="relative">
                <input
                  type={showCurrentPass ? "text" : "password"}
                  placeholder={t('currentPassPlaceholder')}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-surface-border bg-surface-input text-text-primary text-xs focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500/40 trans-all placeholder:text-text-muted"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPass(!showCurrentPass)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary p-1 cursor-pointer"
                >
                  {showCurrentPass ? <PiEyeSlash size={16} /> : <PiEye size={16} />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-text-primary mb-1">
                {t('newPassword')}
              </label>
              <div className="relative">
                <input
                  type={showNewPass ? "text" : "password"}
                  placeholder={t('newPassPlaceholder')}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-surface-border bg-surface-input text-text-primary text-xs focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500/40 trans-all placeholder:text-text-muted"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPass(!showNewPass)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary p-1 cursor-pointer"
                >
                  {showNewPass ? <PiEyeSlash size={16} /> : <PiEye size={16} />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-text-primary mb-1">
                {t('confirmNewPassword')}
              </label>
              <div className="relative">
                <input
                  type={showConfirmPass ? "text" : "password"}
                  placeholder={t('confirmPassPlaceholder')}
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-surface-border bg-surface-input text-text-primary text-xs focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500/40 trans-all placeholder:text-text-muted"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPass(!showConfirmPass)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary p-1 cursor-pointer"
                >
                  {showConfirmPass ? <PiEyeSlash size={16} /> : <PiEye size={16} />}
                </button>
              </div>
            </div>

            <div className="pt-1">
              <button
                type="submit"
                disabled={changePasswordMutation.isPending}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl text-white text-xs font-semibold trans-all hover:-translate-y-0.5 hover:shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                style={{ background: 'linear-gradient(135deg, #f59e0b, #d97706)', boxShadow: '0 3px 12px rgba(245, 158, 11, 0.25)' }}
              >
                {changePasswordMutation.isPending && <PiSpinnerGap className="animate-spin" size={16} />}
                {changePasswordMutation.isPending ? t('updating') : t('updatePassword')}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
