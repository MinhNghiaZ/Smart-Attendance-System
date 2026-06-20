"use client";
import { PiX, PiKey, PiTrash, PiWarning } from 'react-icons/pi';
import clsx from 'clsx';
import type { LecturerStudent } from '../_types';
import { useLanguage } from '@/context/LanguageContext';

interface Props {
  student: LecturerStudent | null;
  isOpen: boolean;
  onClose: () => void;
}

export default function StudentDetailPanel({ student, isOpen, onClose }: Props) {
  const { language } = useLanguage();

  if (!student) return null;

  return (
    <>
      {/* Overlay */}
      <div
        className={clsx(
          "fixed inset-0 bg-black/30 backdrop-blur-sm z-40 trans-all",
          isOpen ? "opacity-100" : "opacity-0 pointer-events-none"
        )}
        onClick={onClose}
      />

      {/* Panel */}
      <div className={clsx(
        "fixed top-0 right-0 h-full w-full max-w-md bg-surface-card border-l border-surface-border z-50 trans-all shadow-2xl flex flex-col",
        isOpen ? "translate-x-0" : "translate-x-full"
      )}>
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-surface-border">
          <h2 className="font-heading text-lg font-bold text-text-primary">
            {language === 'vi' ? 'Chi tiết sinh viên' : 'Student Details'}
          </h2>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-surface-card-hover text-text-muted trans-all">
            <PiX size={20} />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar">
          {/* Avatar + Name */}
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl flex items-center justify-center text-white text-xl font-bold"
                 style={{ background: 'linear-gradient(135deg, #0d9488, #0f766e)' }}>
              {student.avatar}
            </div>
            <div>
              <h3 className="text-lg font-bold text-text-primary">{student.name}</h3>
              <p className="text-sm text-text-muted">{student.mssv}</p>
            </div>
          </div>

          {/* Info Grid */}
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-[10px] uppercase tracking-wider font-semibold text-text-muted">Email</label>
                <p className="text-sm text-text-primary mt-1 font-medium">{student.email}</p>
              </div>
              <div>
                <label className="text-[10px] uppercase tracking-wider font-semibold text-text-muted">{language === 'vi' ? 'Lớp' : 'Class'}</label>
                <p className="text-sm mt-1 font-semibold" style={{ color: '#0d9488' }}>{student.classId} - {student.className}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-[10px] uppercase tracking-wider font-semibold text-text-muted">{language === 'vi' ? 'Chuyên cần' : 'Attendance'}</label>
                <p className={clsx(
                  "text-2xl font-heading font-bold mt-1",
                  student.attendanceRate >= 90 ? "text-emerald-600" : student.attendanceRate >= 80 ? "text-amber-600" : "text-red-500"
                )}>
                  {student.attendanceRate}%
                </p>
              </div>
              <div>
                <label className="text-[10px] uppercase tracking-wider font-semibold text-text-muted">Face Data</label>
                <p className={clsx(
                  "text-sm mt-1 font-semibold",
                  student.faceRegistered ? "text-emerald-600" : "text-red-500"
                )}>
                  {student.faceRegistered
                    ? (language === 'vi' ? '✅ Đã đăng ký' : '✅ Registered')
                    : (language === 'vi' ? '❌ Chưa đăng ký' : '❌ Not registered')}
                </p>
              </div>
            </div>

            <div>
              <label className="text-[10px] uppercase tracking-wider font-semibold text-text-muted">{language === 'vi' ? 'Trạng thái' : 'Status'}</label>
              <p className={clsx("text-sm mt-1 font-semibold", student.isActive ? "text-emerald-600" : "text-red-500")}>
                {student.isActive
                  ? (language === 'vi' ? 'Hoạt động' : 'Active')
                  : (language === 'vi' ? 'Đã khóa' : 'Locked')}
              </p>
            </div>
          </div>

          <div className="border-t border-surface-border my-2" />

          {/* Actions */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold text-text-muted uppercase tracking-wider">
              {language === 'vi' ? 'Thao tác' : 'Actions'}
            </h4>
            <button className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl border border-surface-border bg-surface-bg hover:bg-amber-500/5 hover:border-amber-500/20 trans-all text-left group">
              <PiKey size={18} className="text-amber-600" />
              <div>
                <p className="text-sm font-semibold text-text-primary group-hover:text-amber-700">
                  {language === 'vi' ? 'Reset mật khẩu' : 'Reset Password'}
                </p>
                <p className="text-[11px] text-text-muted">
                  {language === 'vi' ? 'Đặt lại mật khẩu cho sinh viên' : 'Reset student password'}
                </p>
              </div>
            </button>

            <button className={clsx(
              "w-full flex items-center gap-3 px-4 py-3 rounded-2xl border trans-all text-left group",
              student.faceDeleteRequested
                ? "border-amber-500/30 bg-amber-500/5 cursor-not-allowed"
                : "border-surface-border bg-surface-bg hover:bg-red-500/5 hover:border-red-500/20"
            )} disabled={student.faceDeleteRequested}>
              <PiTrash size={18} className={student.faceDeleteRequested ? "text-amber-600" : "text-red-500"} />
              <div>
                <p className={clsx("text-sm font-semibold", student.faceDeleteRequested ? "text-amber-700" : "text-text-primary group-hover:text-red-600")}>
                  {student.faceDeleteRequested
                    ? (language === 'vi' ? 'Đang chờ Admin duyệt xóa' : 'Pending Admin approval')
                    : (language === 'vi' ? 'Yêu cầu xóa Face Data' : 'Request Delete Face Data')}
                </p>
                <p className="text-[11px] text-text-muted">
                  {student.faceDeleteRequested
                    ? (language === 'vi' ? 'Yêu cầu đã được gửi' : 'Request has been sent')
                    : (language === 'vi' ? 'Gửi yêu cầu xóa dữ liệu khuôn mặt cho Admin' : 'Send face data deletion request to Admin')}
                </p>
              </div>
            </button>

            {student.faceDeleteRequested && (
              <div className="flex items-start gap-2 px-4 py-3 rounded-2xl bg-amber-500/5 border border-amber-500/20">
                <PiWarning size={16} className="text-amber-600 flex-shrink-0 mt-0.5" />
                <p className="text-[11px] text-amber-700 font-medium">
                  {language === 'vi'
                    ? 'Yêu cầu xóa Face Data đã được gửi đến Admin. Vui lòng chờ duyệt.'
                    : 'Face Data deletion request has been sent to Admin. Please wait for approval.'}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
