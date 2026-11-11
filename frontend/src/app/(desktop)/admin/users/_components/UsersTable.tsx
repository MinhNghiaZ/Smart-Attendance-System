"use client";
import { PiUserFocus, PiPencilSimple } from 'react-icons/pi';
import clsx from 'clsx';
import type { User } from '@/lib/types/api';
import { useTranslations } from 'next-intl';

interface Props {
  users: User[];
  onSelectUser: (user: User) => void;
  isLoading?: boolean;
}

export default function UsersTable({ users, onSelectUser, isLoading }: Props) {
  const tAdmin = useTranslations('Admin');
  const t = useTranslations('Admin.UsersTable');

  return (
    <div className="flex-1 flex flex-col min-h-0 relative">
      <div className="overflow-auto custom-scrollbar flex-1 relative">
        <table className="w-full text-left border-collapse min-w-[800px] relative">
          <thead className="sticky top-0 z-10">
            <tr className="bg-surface-input text-text-muted text-xs uppercase tracking-wider border-b border-surface-border">
              <th className="py-4 px-6 font-semibold">{t('user')}</th>
              <th className="py-4 px-6 font-semibold">{t('id')}</th>
              <th className="py-4 px-6 font-semibold">{tAdmin("role")}</th>
              <th className="py-4 px-6 font-semibold">{t('faceData')}</th>
              <th className="py-4 px-6 font-semibold text-center">{tAdmin("status")}</th>
              <th className="py-4 px-6 font-semibold text-right"></th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
               <tr><td colSpan={6} className="py-8 text-center text-text-muted">{t('loading')}</td></tr>
            ) : users.length === 0 ? (
               <tr><td colSpan={6} className="py-8 text-center text-text-muted">{t('noUsersFound')}</td></tr>
            ) : (
              users.map(user => {
                const faceRegistered = user.hasFaceRegistered;
                return (
                  <tr key={user.userId}
                      className="border-b border-surface-border/50 last:border-0 row-hover group cursor-pointer"
                      onClick={() => onSelectUser(user)}>
                    {/* 1. User: Avatar + Full Name + Email */}
                    <td className="py-4 px-6">
                      <div className="flex items-center gap-3">
                        {user.avatarUrl ? (
                          <img
                            src={user.avatarUrl}
                            alt={user.fullName || user.username}
                            className="w-9 h-9 rounded-full object-cover border border-surface-border shrink-0 shadow-sm"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-accent/10 text-accent flex items-center justify-center text-xs font-bold shrink-0 border border-accent/20">
                            {(user.fullName || user.username || '?').charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-text-primary truncate">
                            {user.fullName || user.username}
                          </p>
                          <p className="text-xs text-text-muted truncate">
                            {user.email}
                          </p>
                        </div>
                      </div>
                    </td>

                    {/* 2. ID: Student/Staff code or username */}
                    <td className="py-4 px-6">
                      <span className="text-xs font-mono font-semibold text-text-secondary bg-surface-input px-2.5 py-1 rounded-md border border-surface-border">
                        {user.studentId || user.username}
                      </span>
                    </td>

                    {/* 3. Role: Badge */}
                    <td className="py-4 px-6">
                      <span
                        className={clsx(
                          "text-xs font-semibold px-2.5 py-1 rounded-md border inline-block whitespace-nowrap",
                          user.role === 'admin'
                            ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20"
                            : user.role === 'lecturer'
                            ? "bg-accent/10 text-accent border-accent/20"
                            : "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20"
                        )}
                      >
                        {user.role === 'admin'
                          ? tAdmin('admin')
                          : user.role === 'lecturer'
                          ? tAdmin('lecturer')
                          : tAdmin('student')}
                      </span>
                    </td>

                    {/* 4. Face Data */}
                    <td className="py-4 px-6">
                      {user.role === 'student' ? (
                        <div className="flex items-center gap-2">
                          <PiUserFocus size={16} className={faceRegistered ? "text-emerald-500" : "text-text-muted"} />
                          {faceRegistered ? (
                            <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                              {t('registered')}
                            </span>
                          ) : (
                            <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-surface-input text-text-muted border border-surface-border">
                              {t('none')}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-text-muted text-xs font-medium pl-2" title="Không áp dụng cho vai trò này">—</span>
                      )}
                    </td>

                    {/* 5. Status */}
                    <td className="py-4 px-6 text-center">
                      <span className={clsx(
                        "inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap trans-all hover:-translate-y-0.5",
                        user.isActive
                          ? "bg-emerald-600 text-white shadow-sm shadow-emerald-200/50"
                          : "bg-slate-500 text-white shadow-sm shadow-slate-200/50"
                      )}>
                        {user.isActive && <span className="w-1.5 h-1.5 rounded-full bg-white/80 animate-pulse"></span>}
                        {user.isActive ? tAdmin("active") : tAdmin("inactive")}
                      </span>
                    </td>

                    {/* 6. Actions */}
                    <td className="py-4 px-6 text-right">
                      <button
                        type="button"
                        aria-label={tAdmin("edit")}
                        title={tAdmin("edit")}
                        className="inline-flex text-text-muted hover:text-accent trans-color p-2.5 rounded-xl hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 cursor-pointer"
                        onClick={(e) => { e.stopPropagation(); onSelectUser(user); }}
                      >
                        <PiPencilSimple size={16} />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
