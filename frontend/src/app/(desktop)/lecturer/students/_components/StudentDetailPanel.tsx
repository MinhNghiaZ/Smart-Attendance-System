"use client";
import { useState } from 'react';
import {
  PiX, PiKey, PiTrash, PiWarning,
  PiUser, PiCalendarCheck, PiUserFocus,
  PiShieldCheck, PiShieldSlash,
} from 'react-icons/pi';
import clsx from 'clsx';
import type { LecturerStudent } from '../_types';
import { useLocale } from 'next-intl';
import ConfirmModal from '@/app/(desktop)/admin/_components/ConfirmModal';
import { useResetStudentPassword } from '@/lib/api/hooks/studentAccounts';
import toast from 'react-hot-toast';

interface Props {
  student: LecturerStudent | null;
  isOpen: boolean;
  onClose: () => void;
}

type TabKey = 'info' | 'actions';

export default function StudentDetailPanel({ student, isOpen, onClose }: Props) {
  const language = useLocale();
  const [activeTab, setActiveTab] = useState<TabKey>('info');
  const [confirmAction, setConfirmAction] = useState<{ type: 'reset' | null, title: string, message: string }>({ type: null, title: '', message: '' });

  const { mutateAsync: resetPassword, isPending } = useResetStudentPassword();

  const handleClose = () => {
    onClose();
    setTimeout(() => setActiveTab('info'), 300);
  };

  const TABS = [
    { key: 'info' as TabKey, label: language === 'vi' ? 'Thông tin' : 'Information', icon: PiUser },
    { key: 'actions' as TabKey, label: language === 'vi' ? 'Thao tác' : 'Actions', icon: PiShieldCheck },
  ];
  
  const handleConfirm = async () => {
    if (!student) return;
    if (confirmAction.type === 'reset') {
      try {
        const res = await resetPassword(student.id); // Note: we assume student.id is userId
        if (res.temporaryPassword) {
           toast.success(
             language === 'vi' ? `Mật khẩu mới: ${res.temporaryPassword}` : `New password: ${res.temporaryPassword}`, 
             { duration: 10000 }
           );
        } else {
           toast.success(language === 'vi' ? "Đặt lại mật khẩu thành công" : "Password reset successfully");
        }
        setConfirmAction({ type: null, title: '', message: '' });
      } catch (err: any) {
        toast.error(err?.message || (language === 'vi' ? "Có lỗi xảy ra" : "An error occurred"));
      }
    }
  };

  return (
    <>
      <ConfirmModal
        isOpen={confirmAction.type !== null}
        title={confirmAction.title}
        message={confirmAction.message}
        type="warning"
        onConfirm={handleConfirm}
        onCancel={() => setConfirmAction({ type: null, title: '', message: '' })}
      />
      {/* Overlay */}
      <div
        className={clsx(
          "fixed inset-0 bg-black/50 backdrop-blur-sm z-40 trans-all",
          isOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none",
        )}
        onClick={handleClose}
      />

      {/* Centered Modal */}
      <div
        className={clsx(
          "fixed inset-0 z-50 flex items-center justify-center p-4 trans-all",
          isOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none",
        )}
      >
        <div
          className={clsx(
            "bg-surface-card w-full max-w-[620px] rounded-3xl shadow-2xl border border-surface-border flex flex-col trans-all overflow-hidden",
            isOpen ? "scale-100 translate-y-0" : "scale-95 translate-y-4",
          )}
          onClick={(e) => e.stopPropagation()}
        >
          {student && (
            <>
              {/* ─── Header ─── */}
              <div className="px-8 pt-6 pb-0 flex items-start justify-between gap-6">
                <div className="flex items-center gap-4">
                  {/* Avatar initials */}
                  <div
                    className="w-14 h-14 rounded-2xl flex items-center justify-center text-white text-xl font-bold flex-shrink-0 shadow-sm"
                    style={{ background: student.isActive ? 'linear-gradient(135deg, #f59e0b, #d97706)' : 'linear-gradient(135deg, #9ca3af, #6b7280)' }}
                  >
                    {student.avatar}
                  </div>
                  <div>
                    <h2 className="font-heading text-xl font-bold text-text-primary">{student.name}</h2>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md mt-1 inline-block uppercase tracking-wider bg-blue-500/10 text-blue-600">
                      {student.mssv}
                    </span>
                  </div>
                </div>
                <button
                  onClick={handleClose}
                  className="p-2 rounded-xl text-text-muted hover:text-text-primary hover:bg-surface-input trans-all shrink-0"
                >
                  <PiX size={20} />
                </button>
              </div>

              {/* ─── Tabs ─── */}
              <div className="px-8 pt-4 flex gap-1 border-b border-surface-border">
                {TABS.map(({ key, label, icon: TabIcon }) => (
                  <button
                    key={key}
                    onClick={() => setActiveTab(key)}
                    className={clsx(
                      "flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold rounded-t-xl trans-all relative",
                      activeTab === key
                        ? "text-amber-600"
                        : "text-text-muted hover:text-text-primary",
                    )}
                  >
                    <TabIcon size={15} />
                    {label}
                    {activeTab === key && (
                      <span className="absolute bottom-0 left-2 right-2 h-[2px] rounded-full bg-amber-500" />
                    )}
                  </button>
                ))}
              </div>

              {/* ─── Tab Content ─── */}
              <div className="px-8 py-6 flex-1 overflow-y-auto custom-scrollbar">
                {/* INFO TAB */}
                {activeTab === 'info' && (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                    {/* Left: Stats */}
                    <div className="space-y-6">
                      <div className="grid grid-cols-2 gap-4">
                        {/* Attendance Rate */}
                        <div className="bg-surface-input rounded-2xl p-4 text-center">
                          <PiCalendarCheck size={20} className="mx-auto text-amber-500 mb-1" />
                          <p className={clsx(
                            "text-lg font-bold",
                            student.attendanceRate >= 80 ? "text-amber-600" : student.attendanceRate >= 60 ? "text-amber-600" : "text-red-500"
                          )}>
                            {student.attendanceRate}%
                          </p>
                          <p className="text-[10px] text-text-muted uppercase font-semibold">
                            {language === 'vi' ? 'Chuyên cần' : 'Attendance'}
                          </p>
                        </div>
                        {/* Face Data */}
                        <div className="bg-surface-input rounded-2xl p-4 text-center">
                          <PiUserFocus size={20} className={clsx("mx-auto mb-1", student.faceRegistered ? "text-amber-500" : "text-red-500")} />
                          <p className={clsx("text-sm font-bold", student.faceRegistered ? "text-amber-600" : "text-red-500")}>
                            {student.faceRegistered
                              ? (language === 'vi' ? 'Đã đăng ký' : 'Registered')
                              : (language === 'vi' ? 'Chưa đăng ký' : 'Not registered')}
                          </p>
                          <p className="text-[10px] text-text-muted uppercase font-semibold">Face Data</p>
                        </div>
                      </div>

                      {/* Student ID */}
                      <div>
                        <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                          {language === 'vi' ? 'Mã sinh viên' : 'Student ID'}
                        </label>
                        <div className="w-full bg-surface-input border border-surface-border rounded-2xl px-4 py-3 text-sm text-blue-600 dark:text-blue-400 font-mono font-bold">
                          {student.mssv}
                        </div>
                      </div>

                      {/* Email */}
                      <div>
                        <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                          Email
                        </label>
                        <div className="w-full bg-surface-input border border-surface-border rounded-2xl px-4 py-3 text-sm text-text-primary">
                          {student.email}
                        </div>
                      </div>
                    </div>

                    {/* Right: Extra info */}
                    <div className="space-y-6">
                      {/* Class */}
                      <div>
                        <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                          {language === 'vi' ? 'Lớp học' : 'Class'}
                        </label>
                        <div className="w-full bg-surface-input border border-surface-border rounded-2xl px-4 py-3 text-sm font-semibold text-amber-600">
                          {student.classId} — {student.className}
                        </div>
                      </div>

                      {/* Status */}
                      <div>
                        <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                          {language === 'vi' ? 'Trạng thái' : 'Status'}
                        </label>
                        <div className={clsx(
                          "w-full bg-surface-input border rounded-2xl px-4 py-3 text-sm font-semibold",
                          student.isActive ? "border-amber-500/20 text-amber-600" : "border-red-500/20 text-red-500"
                        )}>
                          {student.isActive
                            ? (language === 'vi' ? '● Hoạt động' : '● Active')
                            : (language === 'vi' ? '● Đã khóa' : '● Locked')}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* ACTIONS TAB */}
                {activeTab === 'actions' && (
                  <div className="space-y-3">
                    <h3 className="text-xs uppercase text-text-muted font-semibold tracking-wider">
                      {language === 'vi' ? 'Thao tác quản lý' : 'Management Actions'}
                    </h3>

                    {/* Reset Password */}
                    <button 
                      onClick={() => setConfirmAction({
                        type: 'reset',
                        title: language === 'vi' ? 'Reset mật khẩu' : 'Reset Password',
                        message: language === 'vi' ? `Bạn có chắc chắn muốn đặt lại mật khẩu cho ${student.name}?` : `Are you sure you want to reset ${student.name}'s password?`
                      })}
                      className="w-full flex items-center gap-3 px-4 py-3 bg-surface-input hover:bg-amber-500/10 border border-surface-border rounded-2xl trans-all group"
                    >
                      <div className="w-9 h-9 rounded-xl bg-amber-500/10 flex items-center justify-center group-hover:bg-amber-500/20 trans-all">
                        <PiKey size={18} className="text-amber-600" />
                      </div>
                      <div className="text-left">
                        <p className="text-sm font-semibold text-text-primary">
                          {language === 'vi' ? 'Reset mật khẩu' : 'Reset Password'}
                        </p>
                        <p className="text-[11px] text-text-muted">
                          {language === 'vi' ? 'Đặt lại mật khẩu cho sinh viên' : 'Reset student password'}
                        </p>
                      </div>
                    </button>

                    {/* Lock / Unlock */}
                    <button 
                      className={clsx(
                        "w-full flex items-center gap-3 px-4 py-3 border rounded-2xl trans-all group",
                        student.isActive
                          ? "bg-surface-input hover:bg-sp-absent/10 border-surface-border"
                          : "bg-surface-input hover:bg-sp-present/10 border-surface-border"
                      )}
                      disabled // Not supported by API yet
                    >
                      <div className={clsx(
                        "w-9 h-9 rounded-xl flex items-center justify-center trans-all",
                        student.isActive
                          ? "bg-sp-absent/10 group-hover:bg-sp-absent/20"
                          : "bg-sp-present/10 group-hover:bg-sp-present/20"
                      )}>
                        {student.isActive
                          ? <PiShieldSlash size={18} className="text-sp-absent" />
                          : <PiShieldCheck size={18} className="text-sp-present" />}
                      </div>
                      <div className="text-left">
                        <p className="text-sm font-semibold text-text-primary opacity-50">
                          {student.isActive
                            ? (language === 'vi' ? 'Khóa tài khoản' : 'Lock account')
                            : (language === 'vi' ? 'Kích hoạt lại' : 'Reactivate')}
                        </p>
                        <p className="text-[11px] text-text-muted opacity-50">
                          {language === 'vi' ? 'Chức năng chưa được hỗ trợ' : 'Feature not supported'}
                        </p>
                      </div>
                    </button>

                    {/* Request Delete Face Data */}
                    <button
                      className={clsx(
                        "w-full flex items-center gap-3 px-4 py-3 rounded-2xl border trans-all group",
                        student.faceDeleteRequested
                          ? "border-amber-500/30 bg-amber-500/5 cursor-not-allowed"
                          : "border-surface-border bg-surface-input hover:bg-sp-absent/5 hover:border-sp-absent/20"
                      )}
                      disabled // Feature not supported yet
                    >
                      <div className={clsx(
                        "w-9 h-9 rounded-xl flex items-center justify-center trans-all",
                        student.faceDeleteRequested
                          ? "bg-amber-500/10"
                          : "bg-sp-absent/10 group-hover:bg-sp-absent/20"
                      )}>
                        <PiTrash size={18} className={student.faceDeleteRequested ? "text-amber-600" : "text-sp-absent"} />
                      </div>
                      <div className="text-left">
                        <p className={clsx(
                          "text-sm font-semibold opacity-50",
                          student.faceDeleteRequested ? "text-amber-700" : "text-text-primary"
                        )}>
                          {student.faceDeleteRequested
                            ? (language === 'vi' ? 'Đang chờ Admin duyệt xóa' : 'Pending Admin approval')
                            : (language === 'vi' ? 'Yêu cầu xóa Face Data' : 'Request Delete Face Data')}
                        </p>
                        <p className="text-[11px] text-text-muted opacity-50">
                           {language === 'vi' ? 'Chức năng chưa được hỗ trợ' : 'Feature not supported'}
                        </p>
                      </div>
                    </button>
                  </div>
                )}
              </div>

              {/* ─── Footer ─── */}
              <div className="px-8 py-4 border-t border-surface-border flex gap-3">
                <button
                  onClick={handleClose}
                  className="flex-1 px-4 py-2.5 border border-surface-border rounded-2xl text-sm font-semibold text-text-secondary hover:bg-surface-card-hover trans-all"
                >
                  {language === 'vi' ? 'Đóng' : 'Close'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}
