"use client";
import { useState } from 'react';
import { PiX, PiUploadSimple } from 'react-icons/pi';
import clsx from 'clsx';
import { useLocale } from 'next-intl';
import { useCreateStudentAccount } from '@/lib/api/hooks/studentAccounts';
import toast from 'react-hot-toast';
import { CLASS_OPTIONS } from '../_utils';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export default function CreateStudentModal({ isOpen, onClose }: Props) {
  const language = useLocale();
  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [sectionId, setSectionId] = useState(CLASS_OPTIONS[1].value);

  const { mutateAsync: createStudent, isPending } = useCreateStudentAccount();

  if (!isOpen) return null;

  const handleSubmit = async () => {
    if (!username || !fullName || !email || !sectionId) {
       toast.error(language === 'vi' ? "Vui lòng điền đầy đủ thông tin" : "Please fill in all fields");
       return;
    }
    try {
      const res = await createStudent({
         username,
         fullName,
         email,
         sectionId
      });
      if (res.temporaryPassword) {
         toast.success(
           language === 'vi' ? `Mật khẩu sinh viên: ${res.temporaryPassword}` : `Student password: ${res.temporaryPassword}`, 
           { duration: 10000 }
         );
      } else {
         toast.success(language === 'vi' ? "Tạo tài khoản sinh viên thành công" : "Student account created successfully");
      }
      setUsername("");
      setFullName("");
      setEmail("");
      onClose();
    } catch (err: any) {
      toast.error(err?.message || (language === 'vi' ? "Có lỗi xảy ra" : "An error occurred"));
    }
  };

  return (
    <>
      {/* Overlay */}
      <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={onClose}>
        <div
          className="bg-surface-card rounded-2xl border border-surface-border w-full max-w-lg shadow-2xl animate-fade-in-up"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between p-6 border-b border-surface-border">
            <h2 className="font-heading text-lg font-bold text-text-primary">
              {language === 'vi' ? 'Tạo tài khoản sinh viên' : 'Create Student Account'}
            </h2>
            <button onClick={onClose} disabled={isPending} className="p-2 rounded-xl hover:bg-surface-card-hover text-text-muted trans-all disabled:opacity-50">
              <PiX size={20} />
            </button>
          </div>

          {/* Form */}
          <div className="p-6 space-y-5 max-h-[70vh] overflow-y-auto custom-scrollbar">
            <div>
              <label className="block text-sm font-semibold text-text-primary mb-1.5">
                {language === 'vi' ? 'Mã số sinh viên (MSSV)' : 'Student ID'}
              </label>
              <input
                type="text"
                value={username}
                onChange={e => setUsername(e.target.value)}
                placeholder={language === 'vi' ? 'VD: 21110001' : 'e.g. 21110001'}
                className="w-full px-4 py-3 rounded-2xl border border-surface-border bg-surface-input text-text-primary text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500/20 trans-all"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-text-primary mb-1.5">
                {language === 'vi' ? 'Họ và tên' : 'Full Name'}
              </label>
              <input
                type="text"
                value={fullName}
                onChange={e => setFullName(e.target.value)}
                placeholder={language === 'vi' ? 'VD: Nguyễn Văn An' : 'e.g. John Doe'}
                className="w-full px-4 py-3 rounded-2xl border border-surface-border bg-surface-input text-text-primary text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500/20 trans-all"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-text-primary mb-1.5">Email</label>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder={language === 'vi' ? 'VD: an.nv@eiu.edu.vn' : 'e.g. an.nv@eiu.edu.vn'}
                className="w-full px-4 py-3 rounded-2xl border border-surface-border bg-surface-input text-text-primary text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500/20 trans-all"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-text-primary mb-1.5">{language === 'vi' ? 'Lớp học phần' : 'Class Section'}</label>
              <select
                value={sectionId}
                onChange={e => setSectionId(e.target.value)}
                className="w-full px-4 py-3 rounded-2xl border border-surface-border bg-surface-input text-text-primary text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500/20 trans-all cursor-pointer"
              >
                {CLASS_OPTIONS.filter(opt => opt.value !== 'all').map(opt => (
                   <option key={opt.value} value={opt.value}>{language === 'vi' ? opt.label : opt.labelEn}</option>
                ))}
              </select>
            </div>

            {/* Import Excel Placeholder */}
            <div className="border-t border-surface-border pt-5">
              <p className="text-xs font-semibold text-text-muted uppercase tracking-wider mb-3">
                {language === 'vi' ? 'Hoặc nhập từ Excel' : 'Or import from Excel'}
              </p>
              <button
                className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-2xl border-2 border-dashed border-surface-border text-text-muted hover:text-amber-600 hover:border-amber-500/30 hover:bg-amber-500/5 trans-all"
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
              disabled={isPending}
              className="flex-1 px-4 py-2.5 rounded-2xl border border-surface-border text-text-primary text-sm font-semibold hover:bg-surface-card-hover trans-all disabled:opacity-50"
            >
              {language === 'vi' ? 'Hủy' : 'Cancel'}
            </button>
            <button
              onClick={handleSubmit}
              disabled={isPending}
              className="flex-1 px-4 py-2.5 rounded-2xl text-white text-sm font-semibold trans-all hover:-translate-y-0.5 hover:shadow-lg disabled:opacity-50"
              style={{ background: 'linear-gradient(135deg, #f59e0b, #d97706)', boxShadow: '0 4px 12px rgba(245, 158, 11, 0.25)' }}
            >
              {isPending ? 'Đang tạo...' : (language === 'vi' ? 'Tạo tài khoản' : 'Create Account')}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
