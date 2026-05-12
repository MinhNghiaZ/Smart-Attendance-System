"use client";
import {
  LuX, LuKeyRound, LuShieldCheck, LuShieldOff,
  LuScanFace, LuCalendarCheck, LuClock, LuBookOpenText,
  LuPlus, LuTrash2, LuSave,
} from 'react-icons/lu';
import clsx from 'clsx';
import type { User } from '../_types';
import { daysAgo, ALL_SUBJECTS } from '../_utils';

interface Props {
  user: User | null;
  isOpen: boolean;
  editName: string;
  setEditName: (v: string) => void;
  editSubjects: string[];
  addSubject: (code: string) => void;
  removeSubject: (code: string) => void;
  onClose: () => void;
}

export default function UserDetailPanel({
  user, isOpen, editName, setEditName, editSubjects,
  addSubject, removeSubject, onClose,
}: Props) {
  return (
    <>
      {/* Overlay */}
      <div className={clsx(
        "fixed inset-0 bg-black/40 backdrop-blur-sm z-40 trans-all",
        isOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
      )} onClick={onClose} />

      {/* Panel */}
      <div className={clsx(
        "fixed top-0 right-0 h-full w-full max-w-[520px] bg-surface-card z-50 shadow-2xl trans-all flex flex-col border-l border-surface-border",
        isOpen ? "translate-x-0" : "translate-x-full"
      )}>
        {user && (
          <>
            {/* Header */}
            <div className="p-6 border-b border-surface-border flex items-start justify-between">
              <div className="flex items-center gap-4">
                <img src={user.avatar} alt={user.name} className="w-14 h-14 rounded-2xl border-2 border-surface-border object-cover" />
                <div>
                  <h2 className="font-heading text-xl font-bold text-text-primary">{user.name}</h2>
                  <p className="text-text-muted text-sm">{user.mssv} • {user.email}</p>
                  <span className={clsx(
                    "text-[10px] font-bold px-2 py-0.5 rounded-md mt-1 inline-block uppercase",
                    user.role === 'lecturer' ? "bg-accent/10 text-accent" : "bg-blue-500/10 text-blue-600"
                  )}>{user.role === 'lecturer' ? 'Giảng viên' : 'Sinh viên'}</span>
                </div>
              </div>
              <button onClick={onClose} className="p-2 rounded-xl text-text-muted hover:text-text-primary hover:bg-surface-input trans-all">
                <LuX size={20} />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar">
              {/* Quick Stats */}
              <div className="grid grid-cols-3 gap-3">
                <div className="bg-surface-input rounded-2xl p-4 text-center">
                  <LuScanFace size={22} className="mx-auto text-accent mb-1" />
                  <p className="text-lg font-bold text-text-primary">{user.faceImages}/{user.faceRequired}</p>
                  <p className="text-[10px] text-text-muted uppercase font-semibold">Face Data</p>
                </div>
                <div className="bg-surface-input rounded-2xl p-4 text-center">
                  <LuCalendarCheck size={22} className="mx-auto text-sp-present mb-1" />
                  <p className="text-lg font-bold text-text-primary">{user.attendanceRate}%</p>
                  <p className="text-[10px] text-text-muted uppercase font-semibold">Chuyên cần</p>
                </div>
                <div className="bg-surface-input rounded-2xl p-4 text-center">
                  <LuClock size={22} className="mx-auto text-sp-late mb-1" />
                  <p className="text-sm font-bold text-text-primary">{daysAgo(user.lastActive)}</p>
                  <p className="text-[10px] text-text-muted uppercase font-semibold">Hoạt động</p>
                </div>
              </div>

              {/* Edit: Name */}
              <div>
                <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">Họ và tên</label>
                <input type="text" value={editName} onChange={e => setEditName(e.target.value)}
                       className="w-full bg-surface-input border border-surface-border rounded-2xl px-4 py-3 text-sm text-text-primary outline-none focus:border-accent trans-all" />
              </div>

              {/* Edit: Subjects */}
              <div>
                <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                  <LuBookOpenText size={14} className="inline mr-1 -mt-0.5" />
                  Môn học đang đăng ký
                </label>
                <div className="flex flex-wrap gap-2 mb-3">
                  {editSubjects.map(code => (
                    <span key={code} className="inline-flex items-center gap-1 px-3 py-1.5 bg-accent/10 text-accent text-xs font-bold rounded-xl">
                      {code}
                      <button onClick={() => removeSubject(code)} className="hover:text-sp-absent trans-color"><LuTrash2 size={12} /></button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2 flex-wrap">
                  {ALL_SUBJECTS.filter(s => !editSubjects.includes(s)).map(code => (
                    <button key={code} onClick={() => addSubject(code)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 border border-dashed border-surface-border text-text-muted text-xs font-semibold rounded-xl hover:border-accent hover:text-accent trans-all">
                      <LuPlus size={12} /> {code}
                    </button>
                  ))}
                </div>
              </div>

              {/* Actions */}
              <div className="space-y-3 pt-2">
                <h3 className="text-xs uppercase text-text-muted font-semibold tracking-wider">Hành động</h3>
                <button className="w-full flex items-center gap-3 px-4 py-3 bg-surface-input hover:bg-amber-500/10 border border-surface-border rounded-2xl trans-all group">
                  <div className="w-9 h-9 rounded-xl bg-amber-500/10 flex items-center justify-center group-hover:bg-amber-500/20 trans-all">
                    <LuKeyRound size={18} className="text-amber-600" />
                  </div>
                  <div className="text-left">
                    <p className="text-sm font-semibold text-text-primary">Reset mật khẩu</p>
                    <p className="text-[11px] text-text-muted">Đặt lại về mật khẩu mặc định</p>
                  </div>
                </button>

                <button className={clsx(
                  "w-full flex items-center gap-3 px-4 py-3 border rounded-2xl trans-all group",
                  user.status === 'active'
                    ? "bg-surface-input hover:bg-sp-absent/10 border-surface-border"
                    : "bg-surface-input hover:bg-sp-present/10 border-surface-border"
                )}>
                  <div className={clsx(
                    "w-9 h-9 rounded-xl flex items-center justify-center trans-all",
                    user.status === 'active' ? "bg-sp-absent/10 group-hover:bg-sp-absent/20" : "bg-sp-present/10 group-hover:bg-sp-present/20"
                  )}>
                    {user.status === 'active'
                      ? <LuShieldOff size={18} className="text-sp-absent" />
                      : <LuShieldCheck size={18} className="text-sp-present" />}
                  </div>
                  <div className="text-left">
                    <p className="text-sm font-semibold text-text-primary">
                      {user.status === 'active' ? 'Khóa tài khoản' : 'Kích hoạt lại'}
                    </p>
                    <p className="text-[11px] text-text-muted">
                      {user.status === 'active' ? 'Chặn người dùng truy cập hệ thống' : 'Cho phép đăng nhập trở lại'}
                    </p>
                  </div>
                </button>
              </div>
            </div>

            {/* Footer */}
            <div className="p-6 border-t border-surface-border flex gap-3">
              <button onClick={onClose} className="flex-1 px-4 py-3 border border-surface-border rounded-2xl text-sm font-semibold text-text-secondary hover:bg-surface-card-hover trans-all">
                Hủy
              </button>
              <button className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-2xl text-sm font-semibold text-white trans-all hover:-translate-y-0.5 hover:shadow-lg"
                      style={{ background: 'linear-gradient(135deg, #10b981, #059669)', boxShadow: '0 4px 15px rgba(16, 185, 129, 0.3)' }}>
                <LuSave size={16} /> Lưu thay đổi
              </button>
            </div>
          </>
        )}
      </div>
    </>
  );
}
