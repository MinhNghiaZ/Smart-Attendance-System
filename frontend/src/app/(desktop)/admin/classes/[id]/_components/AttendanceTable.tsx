"use client";
import { LuCircleCheck, LuClock, LuCircleX } from 'react-icons/lu';
import clsx from 'clsx';
import type { Student } from '../_types';

interface Props {
  students: Student[];
  attendance: Record<string, string>;
  onStatusChange: (studentId: string, status: string) => void;
}

export default function AttendanceTable({ students, attendance, onStatusChange }: Props) {
  return (
    <div className="bg-surface-card rounded-[20px] overflow-hidden border border-surface-border shadow-sm animate-fade-in-up stagger-1">
      <div className="overflow-x-auto custom-scrollbar">
        <table className="w-full text-left border-collapse min-w-[900px]">
          <thead>
            <tr className="bg-surface-input text-text-muted text-xs uppercase tracking-wider border-b border-surface-border">
              <th className="py-4 px-6 font-semibold w-16">#</th>
              <th className="py-4 px-6 font-semibold">Sinh Viên</th>
              <th className="py-4 px-6 font-semibold">MSSV</th>
              <th className="py-4 px-6 font-semibold">Giờ Điểm Danh</th>
              <th className="py-4 px-6 font-semibold">Phương Thức</th>
              <th className="py-4 px-6 font-semibold">AI Confidence</th>
              <th className="py-4 px-6 font-semibold text-center border-l border-surface-border" colSpan={3}>
                Điều chỉnh thủ công (Radio)
              </th>
            </tr>
            <tr className="bg-surface-input/50 text-text-muted text-[10px] uppercase border-b border-surface-border">
              <th colSpan={6}></th>
              <th className="py-2 px-2 text-center text-sp-present font-bold border-l border-surface-border">Có Mặt</th>
              <th className="py-2 px-2 text-center text-sp-late font-bold">Trễ</th>
              <th className="py-2 px-2 text-center text-sp-absent font-bold">Vắng</th>
            </tr>
          </thead>
          <tbody>
            {students.map((student, idx) => {
              const currentStatus = attendance[student.id];
              return (
                <tr key={student.id} className="border-b border-surface-border/50 last:border-0 hover:bg-surface-card-hover trans-color">
                  <td className="py-4 px-6 text-text-secondary font-medium">{idx + 1}</td>
                  <td className="py-4 px-6">
                    <div className="flex items-center gap-3">
                      <img src={student.img} alt={student.name} className="w-8 h-8 rounded-full border border-surface-border object-cover" />
                      <span className="text-text-primary font-semibold text-sm">{student.name}</span>
                    </div>
                  </td>
                  <td className="py-4 px-6 text-text-secondary font-medium text-sm">{student.mssv}</td>
                  <td className="py-4 px-6">
                    <span className="inline-flex items-center px-3 py-1.5 rounded-xl text-xs font-semibold bg-surface-input text-text-secondary border border-surface-border/50">
                      {student.time}
                    </span>
                  </td>
                  <td className="py-4 px-6">
                    <span className={clsx(
                      "text-xs font-medium px-2 py-1 rounded-md",
                      student.method.includes("AI") ? "bg-accent/10 text-accent" :
                      student.method.includes("Thủ công") ? "bg-amber-500/10 text-amber-600" :
                      "bg-surface-input text-text-muted"
                    )}>
                      {student.method}
                    </span>
                  </td>
                  <td className="py-4 px-6 text-text-muted font-mono text-sm">{student.confidence}</td>

                  {/* Radio: Present */}
                  <td className="py-4 px-2 text-center border-l border-surface-border">
                    <label className="flex items-center justify-center cursor-pointer group">
                      <input type="radio" name={`status-${student.id}`} value="Present"
                        checked={currentStatus === 'Present'} onChange={() => onStatusChange(student.id, 'Present')} className="hidden" />
                      <div className={clsx("w-8 h-8 rounded-full flex items-center justify-center trans-all",
                        currentStatus === 'Present' ? "bg-sp-present text-white shadow-[0_0_15px_rgba(16,185,129,0.4)] scale-110" : "bg-surface-input text-text-muted group-hover:bg-sp-present/20 group-hover:text-sp-present"
                      )}><LuCircleCheck size={18} /></div>
                    </label>
                  </td>
                  {/* Radio: Late */}
                  <td className="py-4 px-2 text-center">
                    <label className="flex items-center justify-center cursor-pointer group">
                      <input type="radio" name={`status-${student.id}`} value="Late"
                        checked={currentStatus === 'Late'} onChange={() => onStatusChange(student.id, 'Late')} className="hidden" />
                      <div className={clsx("w-8 h-8 rounded-full flex items-center justify-center trans-all",
                        currentStatus === 'Late' ? "bg-sp-late text-white shadow-[0_0_15px_rgba(245,158,11,0.4)] scale-110" : "bg-surface-input text-text-muted group-hover:bg-sp-late/20 group-hover:text-sp-late"
                      )}><LuClock size={18} /></div>
                    </label>
                  </td>
                  {/* Radio: Absent */}
                  <td className="py-4 px-2 text-center">
                    <label className="flex items-center justify-center cursor-pointer group">
                      <input type="radio" name={`status-${student.id}`} value="Absent"
                        checked={currentStatus === 'Absent'} onChange={() => onStatusChange(student.id, 'Absent')} className="hidden" />
                      <div className={clsx("w-8 h-8 rounded-full flex items-center justify-center trans-all",
                        currentStatus === 'Absent' ? "bg-sp-absent text-white shadow-[0_0_15px_rgba(239,68,68,0.4)] scale-110" : "bg-surface-input text-text-muted group-hover:bg-sp-absent/20 group-hover:text-sp-absent"
                      )}><LuCircleX size={18} /></div>
                    </label>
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
