"use client";
import Link from 'next/link';
import { PiArrowRight } from 'react-icons/pi';
import type { ClassListItem } from '../_types';

interface Props {
  classes: ClassListItem[];
}

export default function ClassesTable({ classes }: Props) {
  return (
    <div className="bg-surface-card rounded-[20px] overflow-hidden border border-surface-border shadow-sm animate-fade-in-up stagger-1">
      <div className="overflow-x-auto custom-scrollbar">
        <table className="w-full text-left border-collapse min-w-[850px]">
          <thead>
            <tr className="bg-surface-input text-text-muted text-xs uppercase tracking-wider border-b border-surface-border">
              <th className="py-4 px-6 font-semibold">Mã Môn</th>
              <th className="py-4 px-6 font-semibold">Môn Học</th>
              <th className="py-4 px-6 font-semibold">Phòng</th>
              <th className="py-4 px-6 font-semibold">Giảng Viên</th>
              <th className="py-4 px-6 font-semibold">Lịch Học</th>
              <th className="py-4 px-6 font-semibold min-w-[160px]">Sĩ Số</th>
              <th className="py-4 px-6 font-semibold text-center">Trạng Thái</th>
              <th className="py-4 px-6 font-semibold text-right"></th>
            </tr>
          </thead>
          <tbody>
            {classes.map((cls, idx) => (
              <tr key={idx} className="border-b border-surface-border/50 last:border-0 hover:bg-surface-card-hover trans-color group">
                <td className="py-5 px-6">
                  <span className="font-bold text-accent font-heading text-base">{cls.id}</span>
                </td>
                <td className="py-5 px-6">
                  <p className="text-text-primary font-semibold text-sm">{cls.name}</p>
                </td>
                <td className="py-5 px-6 text-text-secondary font-medium text-sm">{cls.room}</td>
                <td className="py-5 px-6 text-text-secondary text-sm">{cls.lecturer}</td>
                <td className="py-5 px-6">
                  <div className="flex flex-col gap-1">
                    <span className="text-sm font-semibold text-text-primary">{cls.schedule}</span>
                    <span className="inline-flex items-center px-2 py-1 rounded-lg text-xs font-medium bg-surface-input text-text-secondary w-fit">
                      {cls.time}
                    </span>
                  </div>
                </td>
                <td className="py-5 px-6">
                  <div className="flex flex-col gap-2">
                    <div className="flex justify-between text-xs">
                      <span className="text-text-primary font-bold">{cls.attendance}</span>
                      <span className="text-text-muted">{cls.progress}%</span>
                    </div>
                    <div className="w-full h-2 bg-surface-input rounded-full overflow-hidden">
                      <div className="h-full rounded-full trans-all"
                        style={{
                          width: `${cls.progress}%`,
                          background: cls.progress >= 80 ? 'linear-gradient(135deg, #10b981, #059669)' : cls.progress >= 50 ? 'linear-gradient(135deg, #f59e0b, #d97706)' : 'linear-gradient(135deg, #ef4444, #dc2626)',
                        }}></div>
                    </div>
                  </div>
                </td>
                <td className="py-5 px-6 text-center">
                  <span className="inline-flex items-center px-3 py-1.5 rounded-full text-xs font-bold trans-all text-white"
                    style={{
                      background: cls.status === 'ongoing' ? 'linear-gradient(135deg, #10b981, #059669)' : cls.status === 'upcoming' ? 'linear-gradient(135deg, #f59e0b, #d97706)' : 'linear-gradient(135deg, #64748b, #475569)',
                      boxShadow: cls.status === 'ongoing' ? '0 4px 12px rgba(16, 185, 129, 0.3)' : cls.status === 'upcoming' ? '0 4px 12px rgba(245, 158, 11, 0.3)' : 'none',
                    }}>
                    {cls.status === 'ongoing' && <span className="w-1.5 h-1.5 rounded-full bg-white mr-1.5 animate-pulse"></span>}
                    {cls.status === 'ongoing' ? 'Đang diễn ra' : cls.status === 'upcoming' ? 'Sắp tới' : 'Đã kết thúc'}
                  </span>
                </td>
                <td className="py-5 px-6 text-right">
                  <Link href={`/admin/classes/${cls.id}`} className="inline-flex text-text-muted hover:text-accent trans-color p-2 rounded-xl hover:bg-accent/5">
                    <PiArrowRight size={18} />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
