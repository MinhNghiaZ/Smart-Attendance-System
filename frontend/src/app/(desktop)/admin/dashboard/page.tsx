"use client";
import { LuUsersRound, LuGraduationCap, LuCircleCheck, LuClock, LuEllipsisVertical, LuTrendingUp } from 'react-icons/lu';
import clsx from 'clsx';

/* Status Cards gradient - SmartPresence DNA */
const stats = [
  {
    title: "Tổng Lớp Học",
    value: "24",
    icon: LuGraduationCap,
    gradient: "linear-gradient(135deg, #6366f1, #4f46e5)",
    shadowColor: "rgba(99, 102, 241, 0.3)",
  },
  {
    title: "Sinh Viên",
    value: "1,254",
    icon: LuUsersRound,
    gradient: "linear-gradient(135deg, #3b82f6, #2563eb)",
    shadowColor: "rgba(59, 130, 246, 0.3)",
  },
  {
    title: "Tỷ lệ Chuyên Cần",
    value: "85%",
    icon: LuCircleCheck,
    gradient: "linear-gradient(135deg, #10b981, #059669)",
    shadowColor: "rgba(16, 185, 129, 0.3)",
  },
  {
    title: "Ca Đang Diễn Ra",
    value: "5",
    icon: LuClock,
    gradient: "linear-gradient(135deg, #f59e0b, #d97706)",
    shadowColor: "rgba(245, 158, 11, 0.3)",
  },
];

/* Mock data */
const activeClasses = [
  { id: "SE101", name: "Nhập môn Kỹ thuật Phần mềm", room: "A1-203", lecturer: "Nguyễn Văn A", attendance: "45/50", time: "07:30 - 09:30", status: "ongoing", progress: 90 },
  { id: "DB201", name: "Cơ sở Dữ liệu", room: "A2-105", lecturer: "Trần Thị B", attendance: "30/30", time: "09:45 - 11:45", status: "upcoming", progress: 100 },
  { id: "NW302", name: "Mạng Máy tính", room: "B1-401", lecturer: "Lê Văn C", attendance: "38/40", time: "07:30 - 09:30", status: "ongoing", progress: 95 },
  { id: "AI405", name: "Trí tuệ Nhân tạo", room: "C3-102", lecturer: "Phạm Văn D", attendance: "15/60", time: "07:30 - 11:45", status: "ongoing", progress: 25 },
];

export default function AdminDashboard() {
  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 animate-fade-in-up">
        <div>
          <h1 className="font-heading text-3xl md:text-4xl font-bold text-text-primary tracking-tight">Dashboard</h1>
          <p className="text-text-muted text-sm mt-1 font-medium">Tổng quan tình hình điểm danh hôm nay</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm text-text-muted">
            <strong className="text-text-secondary">11 Tháng 5, 2026</strong>
          </span>
          <button className="text-white px-5 py-2.5 rounded-2xl text-sm font-semibold trans-all hover:-translate-y-0.5 hover:shadow-lg active:translate-y-0"
                  style={{ background: 'linear-gradient(135deg, #6366f1, #4f46e5)', boxShadow: '0 4px 15px rgba(99, 102, 241, 0.3)' }}>
            Xuất Báo Cáo
          </button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        {stats.map((stat, idx) => {
          const Icon = stat.icon;
          return (
            <div
              key={idx}
              className={clsx(
                "rounded-[20px] p-6 text-white trans-all hover:-translate-y-1.5 cursor-default group animate-fade-in-up",
                `stagger-${idx + 1}`
              )}
              style={{
                background: stat.gradient,
                boxShadow: `0 8px 25px ${stat.shadowColor}`,
              }}
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-white/80 mb-1">{stat.title}</p>
                  <h3 className="font-heading text-4xl font-bold">{stat.value}</h3>
                </div>
                <div className="w-14 h-14 rounded-2xl bg-white/20 backdrop-blur-sm flex items-center justify-center trans-all group-hover:scale-110 group-hover:rotate-3">
                  <Icon size={26} className="text-white" />
                </div>
              </div>
              <div className="flex items-center gap-1.5 mt-4 text-sm text-white/70">
                <LuTrendingUp size={14} />
                <span>+12% so với tuần trước</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Bảng giám sát lớp học */}
      <div className="bg-surface-card rounded-[20px] overflow-hidden trans-all hover:shadow-xl animate-fade-in-up stagger-4 border border-surface-border/50"
           style={{ boxShadow: '0 4px 20px rgba(0, 0, 0, 0.06)' }}>
        <div className="p-6 border-b border-surface-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-heading text-xl font-bold text-text-primary">🎓 Giám sát Lớp học</h2>
            <p className="text-sm text-text-muted mt-0.5">Theo dõi trực tiếp các lớp đang diễn ra</p>
          </div>
          <button className="text-sm font-semibold px-4 py-2 rounded-2xl trans-all hover:-translate-y-0.5 bg-accent/10 text-accent hover:bg-accent/20">
            Xem tất cả
          </button>
        </div>

        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left border-collapse min-w-[850px]">
            <thead>
              <tr className="bg-surface-input text-text-muted text-xs uppercase tracking-wider border-b border-surface-border">
                <th className="py-4 px-6 font-semibold">Mã Môn</th>
                <th className="py-4 px-6 font-semibold">Môn Học</th>
                <th className="py-4 px-6 font-semibold">Phòng</th>
                <th className="py-4 px-6 font-semibold">Giảng Viên</th>
                <th className="py-4 px-6 font-semibold">Giờ Học</th>
                <th className="py-4 px-6 font-semibold min-w-[160px]">Sĩ Số</th>
                <th className="py-4 px-6 font-semibold text-center">Trạng Thái</th>
                <th className="py-4 px-6 font-semibold text-right"></th>
              </tr>
            </thead>
            <tbody>
              {activeClasses.map((cls, idx) => (
                <tr
                  key={idx}
                  className="border-b border-surface-border/50 last:border-0 hover:bg-surface-card-hover trans-color group"
                >
                  <td className="py-5 px-6">
                    <span className="font-bold text-accent font-heading text-base">{cls.id}</span>
                  </td>
                  <td className="py-5 px-6">
                    <p className="text-text-primary font-semibold text-sm">{cls.name}</p>
                  </td>
                  <td className="py-5 px-6 text-text-secondary font-medium text-sm">{cls.room}</td>
                  <td className="py-5 px-6 text-text-secondary text-sm">{cls.lecturer}</td>
                  <td className="py-5 px-6">
                    <span className="inline-flex items-center px-3 py-1.5 rounded-xl text-xs font-semibold bg-surface-input text-text-secondary border border-surface-border/50">
                      {cls.time}
                    </span>
                  </td>
                  <td className="py-5 px-6">
                    <div className="flex flex-col gap-2">
                      <div className="flex justify-between text-xs">
                        <span className="text-text-primary font-bold">{cls.attendance}</span>
                        <span className="text-text-muted">{cls.progress}%</span>
                      </div>
                      <div className="w-full h-2 bg-surface-input rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full trans-all"
                          style={{
                            width: `${cls.progress}%`,
                            background: cls.progress >= 80
                              ? 'linear-gradient(135deg, #10b981, #059669)'
                              : cls.progress >= 50
                              ? 'linear-gradient(135deg, #f59e0b, #d97706)'
                              : 'linear-gradient(135deg, #ef4444, #dc2626)',
                            transition: 'width 1s ease-out',
                          }}
                        ></div>
                      </div>
                    </div>
                  </td>
                  <td className="py-5 px-6 text-center">
                    <span className="inline-flex items-center px-3 py-1.5 rounded-full text-xs font-bold trans-all text-white"
                    style={{
                      background: cls.status === 'ongoing'
                        ? 'linear-gradient(135deg, #10b981, #059669)'
                        : 'linear-gradient(135deg, #f59e0b, #d97706)',
                      boxShadow: cls.status === 'ongoing'
                        ? '0 4px 12px rgba(16, 185, 129, 0.3)'
                        : '0 4px 12px rgba(245, 158, 11, 0.3)',
                    }}>
                      {cls.status === 'ongoing' && <span className="w-1.5 h-1.5 rounded-full bg-white mr-1.5 animate-pulse"></span>}
                      {cls.status === 'ongoing' ? 'Đang diễn ra' : 'Sắp tới'}
                    </span>
                  </td>
                  <td className="py-5 px-6 text-right">
                    <button className="text-text-muted hover:text-accent trans-color p-2 rounded-xl hover:bg-accent/5">
                      <LuEllipsisVertical size={18} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
