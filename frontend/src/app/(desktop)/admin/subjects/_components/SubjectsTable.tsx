"use client";
import { PiPencil, PiTrash } from 'react-icons/pi';
import type { Subject } from '../_types';

interface Props {
  subjects: Subject[];
}

export default function SubjectsTable({ subjects }: Props) {
  return (
    <div className="bg-surface-card rounded-[20px] overflow-hidden border border-surface-border/50">
      <div className="overflow-x-auto custom-scrollbar">
        <table className="w-full text-left border-collapse min-w-[600px]">
          <thead>
            <tr className="bg-surface-input text-text-muted text-xs uppercase tracking-wider border-b border-surface-border">
              <th className="py-4 px-6 font-semibold">Mã Môn</th>
              <th className="py-4 px-6 font-semibold">Tên Môn</th>
              <th className="py-4 px-6 font-semibold text-center">Tín Chỉ</th>
              <th className="py-4 px-6 font-semibold text-center">Số Lớp</th>
              <th className="py-4 px-6 font-semibold text-right">Thao Tác</th>
            </tr>
          </thead>
          <tbody>
            {subjects.map((sub) => (
              <tr key={sub.id} className="border-b border-surface-border/50 last:border-0 hover:bg-surface-card-hover trans-color">
                <td className="py-4 px-6">
                  <span className="font-bold text-accent font-heading text-sm">{sub.code}</span>
                </td>
                <td className="py-4 px-6">
                  <span className="text-text-primary font-semibold text-sm">{sub.name}</span>
                </td>
                <td className="py-4 px-6 text-center">
                  <span className="text-text-secondary text-sm">{sub.credit}</span>
                </td>
                <td className="py-4 px-6 text-center">
                  <span className="text-text-secondary text-sm">{sub.sectionsCount}</span>
                </td>
                <td className="py-4 px-6 text-right">
                  <div className="flex justify-end gap-2">
                    <button className="p-2 text-text-muted hover:text-blue-500 hover:bg-blue-500/10 rounded-xl trans-all">
                      <PiPencil size={16} />
                    </button>
                    <button className="p-2 text-text-muted hover:text-red-500 hover:bg-red-500/10 rounded-xl trans-all">
                      <PiTrash size={16} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
