"use client";
import { useState } from 'react';
import { PiPencil, PiTrash } from 'react-icons/pi';
import type { Subject } from '../_types';
import { useTranslations, useLocale } from 'next-intl';
import ConfirmModal from '../../_components/ConfirmModal';

interface Props {
  subjects: Subject[];
}

export default function SubjectsTable({ subjects }: Props) {
  const t = useTranslations('Admin');
  const language = useLocale();
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const getSubjectNameText = (name: string) => {
    if (language === 'vi') return name;
    const dict: Record<string, string> = {
      'Nhập môn Kỹ thuật Phần mềm': 'Introduction to Software Engineering',
      'Cơ sở Dữ liệu': 'Database Systems',
      'Mạng Máy tính': 'Computer Networks',
      'Trí tuệ Nhân tạo': 'Artificial Intelligence',
      'Lập trình di động': 'Mobile App Development',
      'An toàn thông tin': 'Information Security',
    };
    return dict[name] || name;
  };

  return (
    <div className="bg-surface-card rounded-2xl overflow-hidden border border-surface-border shadow-sm flex-1 flex flex-col min-h-0">
      <div className="overflow-auto custom-scrollbar flex-1">
        <table className="w-full text-left border-collapse min-w-[600px] relative">
          <thead className="sticky top-0 z-10 bg-surface-input">
            <tr className="text-text-muted text-xs uppercase tracking-wider border-b border-surface-border">
              <th className="py-4 px-6 font-semibold">{t("classId")}</th>
              <th className="py-4 px-6 font-semibold">{t("subjectName")}</th>
              <th className="py-4 px-6 font-semibold text-center">{t("credits")}</th>
              <th className="py-4 px-6 font-semibold text-center">{t("classesCount")}</th>
              <th className="py-4 px-6 font-semibold text-right">{t("actions")}</th>
            </tr>
          </thead>
          <tbody>
            {subjects.map((sub) => (
              <tr key={sub.id} className="border-b border-surface-border/50 last:border-0 hover:bg-surface-card-hover trans-color">
                <td className="py-4 px-6">
                  <span className="font-bold text-accent font-heading text-sm">{sub.code}</span>
                </td>
                <td className="py-4 px-6">
                  <span className="text-text-primary font-semibold text-sm">{getSubjectNameText(sub.name)}</span>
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
                    <button onClick={() => setDeleteId(sub.id)} className="p-2 text-text-muted hover:text-red-500 hover:bg-red-500/10 rounded-xl trans-all">
                      <PiTrash size={16} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ConfirmModal
        isOpen={deleteId !== null}
        title={language === 'vi' ? 'Xóa Môn Học' : 'Delete Subject'}
        message={language === 'vi' ? 'Bạn có chắc chắn muốn xóa môn học này? Hành động này không thể hoàn tác.' : 'Are you sure you want to delete this subject? This action cannot be undone.'}
        type="delete"
        onConfirm={() => console.log('Delete subject', deleteId)}
        onCancel={() => setDeleteId(null)}
      />
    </div>
  );
}
