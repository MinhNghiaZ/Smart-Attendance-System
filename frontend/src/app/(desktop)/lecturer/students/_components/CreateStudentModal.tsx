"use client";
import { PiX, PiUploadSimple } from 'react-icons/pi';
import clsx from 'clsx';
import { useLanguage } from '@/context/LanguageContext';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export default function CreateStudentModal({ isOpen, onClose }: Props) {
  const { language } = useLanguage();

  if (!isOpen) return null;

  return (
    <>
      {/* Overlay */}
      <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={onClose}>
        <div
          className="bg-surface-card rounded-[20px] border border-surface-border w-full max-w-lg shadow-2xl animate-fade-in-up"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between p-6 border-b border-surface-border">
            <h2 className="font-heading text-lg font-bold text-text-primary">
              {language === 'vi' ? 'Tạo tài khoản sinh viên' : 'Create Student Account'}
            </h2>
            <button onClick={onClose} className="p-2 rounded-xl hover:bg-surface-card-hover text-text-muted trans-all">
              <PiX size={20} />
            </button>
          </div>

          {/* Form */}
          <div className="p-6 space-y-5">
            <div>
              <label className="block text-sm font-semibold text-text-primary mb-1.5">
                {language === 'vi' ? 'Mã số sinh viên (MSSV)' : 'Student ID'}
              </label>
              <input
                type="text"
                placeholder={language === 'vi' ? 'VD: 21110001' : 'e.g. 21110001'}
                className="w-full px-4 py-3 rounded-2xl border border-surface-border bg-surface-input text-text-primary text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500/20 trans-all"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-text-primary mb-1.5">
                {language === 'vi' ? 'Họ và tên' : 'Full Name'}
              </label>
              <input
                type="text"
                placeholder={language === 'vi' ? 'VD: Nguyễn Văn An' : 'e.g. John Doe'}
                className="w-full px-4 py-3 rounded-2xl border border-surface-border bg-surface-input text-text-primary text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500/20 trans-all"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-text-primary mb-1.5">Email</label>
              <input
                type="email"
                placeholder={language === 'vi' ? 'VD: an.nv@eiu.edu.vn' : 'e.g. an.nv@eiu.edu.vn'}
                className="w-full px-4 py-3 rounded-2xl border border-surface-border bg-surface-input text-text-primary text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500/20 trans-all"
              />
            </div>

            {/* Import Excel Placeholder */}
            <div className="border-t border-surface-border pt-5">
              <p className="text-xs font-semibold text-text-muted uppercase tracking-wider mb-3">
                {language === 'vi' ? 'Hoặc nhập từ Excel' : 'Or import from Excel'}
              </p>
              <button
                className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-2xl border-2 border-dashed border-surface-border text-text-muted hover:text-teal-600 hover:border-teal-500/30 hover:bg-teal-500/5 trans-all"
              >
                <PiUploadSimple size={18} />
                <span className="text-sm font-medium">
                  {language === 'vi' ? 'Tải lên file Excel (.xlsx)' : 'Upload Excel file (.xlsx)'}
                </span>
              </button>
              <p className="text-[10px] text-text-muted mt-2 text-center">
                {language === 'vi' ? 'Tính năng sẽ được kích hoạt khi kết nối Backend' : 'Feature will be enabled when connected to Backend'}
              </p>
            </div>
          </div>

          {/* Footer */}
          <div className="flex gap-3 p-6 pt-0">
            <button
              onClick={onClose}
              className="flex-1 px-4 py-2.5 rounded-2xl border border-surface-border text-text-primary text-sm font-semibold hover:bg-surface-card-hover trans-all"
            >
              {language === 'vi' ? 'Hủy' : 'Cancel'}
            </button>
            <button
              className="flex-1 px-4 py-2.5 rounded-2xl text-white text-sm font-semibold trans-all hover:-translate-y-0.5 hover:shadow-lg"
              style={{ background: 'linear-gradient(135deg, #0d9488, #0f766e)', boxShadow: '0 4px 12px rgba(13, 148, 136, 0.25)' }}
            >
              {language === 'vi' ? 'Tạo tài khoản' : 'Create Account'}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
