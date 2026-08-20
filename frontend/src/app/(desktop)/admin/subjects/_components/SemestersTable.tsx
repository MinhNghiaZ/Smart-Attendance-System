"use client";
import { useState } from 'react';
import { PiPencil, PiTrash } from 'react-icons/pi';
import type { Semester } from '../_types';
import { useTranslations, useLocale } from 'next-intl';
import ConfirmModal from '../../_components/ConfirmModal';
import EditSemesterModal from './EditSemesterModal';

import { useDeleteSemester } from '@/lib/api/hooks/academic';
import toast from 'react-hot-toast';

interface Props {
  semesters: Semester[];
}

export default function SemestersTable({ semesters }: Props) {
  const t = useTranslations('Admin');
  const tSem = useTranslations('Admin.SemestersTable');
  const language = useLocale();
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [editSemester, setEditSemester] = useState<Semester | null>(null);

  const deleteSemesterMutation = useDeleteSemester();

  const handleDeleteSemester = async () => {
    if (!deleteId) return;
    try {
      await deleteSemesterMutation.mutateAsync(deleteId);
      toast.success(tSem('deleteSuccess'));
      setDeleteId(null);
    } catch (err: any) {
      toast.error(
        err.response?.data?.error?.message ||
        err.response?.data?.message ||
        err.message ||
        tSem('deleteError')
      );
    }
  };

  const getSemesterName = (name: string) => {
    if (language === 'vi') return name;
    return name.replace('Học kỳ', 'Semester');
  };

  return (
    <div className="bg-surface-card rounded-2xl overflow-hidden border border-surface-border shadow-sm flex-1 flex flex-col min-h-0">
      <div className="overflow-auto custom-scrollbar flex-1">
        <table className="w-full text-left border-collapse min-w-[600px] relative">
          <thead className="sticky top-0 z-10 bg-surface-input">
            <tr className="text-text-muted text-xs uppercase tracking-wider border-b border-surface-border">
              <th className="py-4 px-6 font-semibold">{t("semesters")}</th>
              <th className="py-4 px-6 font-semibold">{t("startDate")}</th>
              <th className="py-4 px-6 font-semibold">{t("endDate")}</th>
              <th className="py-4 px-6 font-semibold text-center">{t("status")}</th>
              <th className="py-4 px-6 font-semibold text-right">{t("actions")}</th>
            </tr>
          </thead>
          <tbody>
            {semesters.map((sem) => (
              <tr key={sem.semesterId} className="border-b border-surface-border/50 last:border-0 hover:bg-surface-card-hover trans-color">
                <td className="py-4 px-6">
                  <span className="text-text-primary font-semibold text-sm">{getSemesterName(sem.semesterName)}</span>
                </td>
                <td className="py-4 px-6">
                  <span className="text-text-secondary text-sm">{new Date(sem.semesterStartDate).toLocaleDateString()}</span>
                </td>
                <td className="py-4 px-6">
                  <span className="text-text-secondary text-sm">{new Date(sem.semesterEndDate).toLocaleDateString()}</span>
                </td>
                <td className="py-4 px-6 text-center">
                  {(() => {
                    const now = new Date();
                    const startDate = new Date(sem.semesterStartDate);
                    const endDate = new Date(sem.semesterEndDate);
                    const isEnded = now > endDate || sem.status === 'closed';
                    const isUpcoming = now < startDate || sem.status === 'upcoming';

                    if (isEnded) {
                      return (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-surface-input text-text-muted border border-surface-border">
                          {t("finishedStatus")}
                        </span>
                      );
                    }

                    if (sem.isActive || sem.status === 'active') {
                      return (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-green-500/10 text-green-500 border border-green-500/20 shadow-sm">
                          <span className="w-1.5 h-1.5 rounded-full bg-green-500 mr-1.5 animate-pulse"></span>
                          {t("activeStatus")}
                        </span>
                      );
                    }

                    if (isUpcoming) {
                      return (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-blue-500/10 text-blue-500 border border-blue-500/20">
                          {t("upcomingStatus")}
                        </span>
                      );
                    }

                    return (
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-amber-500/10 text-amber-500 border border-amber-500/20">
                        {t("inactiveStatus")}
                      </span>
                    );
                  })()}
                </td>
                <td className="py-4 px-6 text-right">
                  <div className="flex justify-end gap-2">
                    <button onClick={() => setEditSemester(sem)} className="p-2 text-text-muted hover:text-blue-500 hover:bg-blue-500/10 rounded-xl trans-all">
                      <PiPencil size={16} />
                    </button>
                    <button onClick={() => setDeleteId(sem.semesterId)} className="p-2 text-text-muted hover:text-red-500 hover:bg-red-500/10 rounded-xl trans-all">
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
        title={tSem('deleteSemesterTitle')}
        message={tSem('deleteSemesterMessage')}
        type="delete"
        onConfirm={handleDeleteSemester}
        onCancel={() => setDeleteId(null)}
      />
      <EditSemesterModal 
        isOpen={editSemester !== null}
        onClose={() => setEditSemester(null)}
        semester={editSemester as import('@/lib/types/api').Semester}
      />
    </div>
  );
}
