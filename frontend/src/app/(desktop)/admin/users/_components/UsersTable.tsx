"use client";
import { PiUserFocus, PiPencilSimple } from 'react-icons/pi';
import clsx from 'clsx';
import type { User } from '../_types';
import { daysAgo, faceStatus } from '../_utils';
import { useTranslations, useLocale } from 'next-intl';

interface Props {
  users: User[];
  onSelectUser: (user: User) => void;
}

export default function UsersTable({ users, onSelectUser }: Props) {
  const language = useLocale();
  const t = useTranslations('Admin');

  const getFaceLabel = (label: string) => {
    if (language === 'vi') return label;
    if (label === 'Đầy đủ') return 'Complete';
    if (label === 'Chưa có') return 'None';
    return label;
  };

  const getDaysAgoText = (text: string) => {
    if (language === 'vi') return text;
    if (text === 'Hôm nay') return 'Today';
    if (text === 'Hôm qua') return 'Yesterday';
    return text.replace(' ngày trước', ' days ago');
  };

  return (
    <div className="bg-surface-card rounded-2xl overflow-hidden border border-surface-border shadow-sm animate-fade-in-up stagger-1 flex-1 flex flex-col min-h-0">
      <div className="overflow-auto custom-scrollbar flex-1">
        <table className="w-full text-left border-collapse min-w-[1000px] relative">
          <thead className="sticky top-0 z-10">
            <tr className="bg-surface-input text-text-muted text-xs uppercase tracking-wider border-b border-surface-border">
              <th className="py-4 px-6 font-semibold">{language === 'vi' ? 'Người Dùng' : 'User'}</th>
              <th className="py-4 px-6 font-semibold">{language === 'vi' ? 'MSSV / Mã GV' : 'ID'}</th>
              <th className="py-4 px-6 font-semibold">{t("role")}</th>
              <th className="py-4 px-6 font-semibold">Face Data</th>
              <th className="py-4 px-6 font-semibold">{language === 'vi' ? 'Chuyên Cần' : 'Attendance'}</th>
              <th className="py-4 px-6 font-semibold">{language === 'vi' ? 'Số Môn' : 'Subjects'}</th>
              <th className="py-4 px-6 font-semibold">{language === 'vi' ? 'Hoạt Động' : 'Activity'}</th>
              <th className="py-4 px-6 font-semibold text-center">{t("status")}</th>
              <th className="py-4 px-6 font-semibold text-right"></th>
            </tr>
          </thead>
          <tbody>
            {users.map(user => {
              const face = faceStatus(user.faceImages, user.faceRequired);
              return (
                <tr key={user.id}
                    className="border-b border-surface-border/50 last:border-0 row-hover group cursor-pointer"
                    onClick={() => onSelectUser(user)}>
                  <td className="py-4 px-6">
                    <div className="flex items-center gap-3">
                      <img src={user.avatar} alt={user.name} className="w-9 h-9 rounded-full border border-surface-border object-cover" />
                      <div>
                        <p className="text-text-primary font-semibold text-sm">{user.name}</p>
                        <p className="text-text-muted text-xs">{user.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="py-4 px-6 text-blue-600 dark:text-blue-400 font-bold text-sm font-mono">{user.mssv}</td>
                  <td className="py-4 px-6">
                    <span className={clsx(
                       "text-xs font-bold px-2.5 py-1 rounded-md whitespace-nowrap",
                       user.role === 'lecturer' ? "bg-accent/10 text-accent" : "bg-blue-500/10 text-blue-600"
                    )}>{user.role === 'lecturer' ? t('lecturer') : t('student')}</span>
                  </td>
                  <td className="py-4 px-6">
                    <div className="flex items-center gap-2">
                      <PiUserFocus size={16} className={face.color} />
                      <span className={clsx("text-xs font-semibold px-2 py-0.5 rounded-md", face.bg, face.color)}>{getFaceLabel(face.label)}</span>
                    </div>
                  </td>
                  <td className="py-4 px-6">
                    <div className="flex items-center gap-2">
                      <div className="w-16 h-2 bg-surface-input rounded-full overflow-hidden">
                        <div className="h-full rounded-full" style={{
                          width: `${user.attendanceRate}%`,
                          background: user.attendanceRate >= 80 ? 'linear-gradient(135deg, #10b981, #059669)' : user.attendanceRate >= 50 ? 'linear-gradient(135deg, #f59e0b, #d97706)' : 'linear-gradient(135deg, #ef4444, #dc2626)',
                        }}></div>
                      </div>
                      <span className="text-xs text-text-secondary font-bold">{user.attendanceRate}%</span>
                    </div>
                  </td>
                  <td className="py-4 px-6 text-text-secondary text-sm font-semibold">{user.enrolledSubjects.length} {language === 'vi' ? 'môn' : 'subjects'}</td>
                  <td className="py-4 px-6 text-text-muted text-xs">{getDaysAgoText(daysAgo(user.lastActive))}</td>
                  <td className="py-4 px-6 text-center">
                    <span className={clsx(
                      "inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap trans-all hover:-translate-y-0.5",
                      user.status === 'active'
                        ? "bg-emerald-600 text-white shadow-sm shadow-emerald-200/50"
                        : "bg-slate-500 text-white shadow-sm shadow-slate-200/50"
                    )}>
                      {user.status === 'active' && <span className="w-1.5 h-1.5 rounded-full bg-white/80 animate-pulse"></span>}
                      {user.status === 'active' ? t("active") : t("inactive")}
                    </span>
                  </td>
                  <td className="py-4 px-6 text-right">
                    <button className="inline-flex text-text-muted hover:text-accent trans-color p-2 rounded-xl hover:bg-accent/5"
                            onClick={(e) => { e.stopPropagation(); onSelectUser(user); }}>
                      <PiPencilSimple size={16} />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
