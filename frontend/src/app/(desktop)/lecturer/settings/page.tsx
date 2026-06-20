"use client";
import { PiLock, PiUser, PiEnvelope, PiShieldCheck } from 'react-icons/pi';
import { useLanguage } from '@/context/LanguageContext';

export default function LecturerSettingsPage() {
  const { language } = useLanguage();

  return (
    <div className="space-y-8 max-w-2xl">
      {/* Page Header */}
      <div className="animate-fade-in-up">
        <h1 className="font-heading text-3xl font-bold text-text-primary tracking-tight">
          {language === 'vi' ? 'Cài đặt' : 'Settings'}
        </h1>
        <p className="text-text-muted text-sm mt-1">
          {language === 'vi' ? 'Quản lý thông tin tài khoản và bảo mật' : 'Manage account information and security'}
        </p>
      </div>

      {/* Account Info (Read-only) */}
      <div className="bg-surface-card rounded-[20px] border border-surface-border p-6 trans-color animate-fade-in-up">
        <h2 className="font-heading text-lg font-bold text-text-primary mb-5 flex items-center gap-2">
          <PiUser size={20} style={{ color: '#0d9488' }} />
          {language === 'vi' ? 'Thông tin tài khoản' : 'Account Information'}
        </h2>
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-[10px] uppercase tracking-wider font-semibold text-text-muted">{language === 'vi' ? 'Họ và tên' : 'Full Name'}</label>
              <div className="mt-1.5 px-4 py-3 rounded-2xl bg-surface-bg border border-surface-border text-sm text-text-primary font-medium">
                Nguyễn Văn A
              </div>
            </div>
            <div>
              <label className="text-[10px] uppercase tracking-wider font-semibold text-text-muted">Email</label>
              <div className="mt-1.5 px-4 py-3 rounded-2xl bg-surface-bg border border-surface-border text-sm text-text-primary font-medium flex items-center gap-2">
                <PiEnvelope size={14} className="text-text-muted" />
                a.nv@eiu.edu.vn
              </div>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-[10px] uppercase tracking-wider font-semibold text-text-muted">{language === 'vi' ? 'Vai trò' : 'Role'}</label>
              <div className="mt-1.5 px-4 py-3 rounded-2xl bg-surface-bg border border-surface-border text-sm font-medium flex items-center gap-2">
                <PiShieldCheck size={14} style={{ color: '#0d9488' }} />
                <span style={{ color: '#0d9488' }}>{language === 'vi' ? 'Giảng viên (Lecturer)' : 'Lecturer'}</span>
              </div>
            </div>
            <div>
              <label className="text-[10px] uppercase tracking-wider font-semibold text-text-muted">{language === 'vi' ? 'Lớp phụ trách' : 'Assigned Classes'}</label>
              <div className="mt-1.5 px-4 py-3 rounded-2xl bg-surface-bg border border-surface-border text-sm text-text-primary font-medium">
                6 {language === 'vi' ? 'lớp' : 'classes'}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Change Password */}
      <div className="bg-surface-card rounded-[20px] border border-surface-border p-6 trans-color animate-fade-in-up">
        <h2 className="font-heading text-lg font-bold text-text-primary mb-5 flex items-center gap-2">
          <PiLock size={20} style={{ color: '#0d9488' }} />
          {language === 'vi' ? 'Đổi mật khẩu' : 'Change Password'}
        </h2>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-text-primary mb-1.5">
              {language === 'vi' ? 'Mật khẩu hiện tại' : 'Current Password'}
            </label>
            <input
              type="password"
              placeholder="••••••••"
              className="w-full px-4 py-3 rounded-2xl border border-surface-border bg-surface-input text-text-primary text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500/20 trans-all"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-text-primary mb-1.5">
              {language === 'vi' ? 'Mật khẩu mới' : 'New Password'}
            </label>
            <input
              type="password"
              placeholder="••••••••"
              className="w-full px-4 py-3 rounded-2xl border border-surface-border bg-surface-input text-text-primary text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500/20 trans-all"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-text-primary mb-1.5">
              {language === 'vi' ? 'Xác nhận mật khẩu mới' : 'Confirm New Password'}
            </label>
            <input
              type="password"
              placeholder="••••••••"
              className="w-full px-4 py-3 rounded-2xl border border-surface-border bg-surface-input text-text-primary text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500/20 trans-all"
            />
          </div>
          <button
            className="w-full sm:w-auto px-6 py-3 rounded-2xl text-white text-sm font-semibold trans-all hover:-translate-y-0.5 hover:shadow-lg mt-2"
            style={{ background: 'linear-gradient(135deg, #0d9488, #0f766e)', boxShadow: '0 4px 15px rgba(13, 148, 136, 0.3)' }}
          >
            {language === 'vi' ? 'Cập nhật mật khẩu' : 'Update Password'}
          </button>
        </div>
      </div>
    </div>
  );
}
