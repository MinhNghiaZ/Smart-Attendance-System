'use client';

import { useState } from 'react';
import { PiPencil, PiTrash, PiMapPin } from 'react-icons/pi';
import type { Room } from '@/lib/types/api';
import { useTranslations } from 'next-intl';
import clsx from 'clsx';
import ConfirmModal from '../../_components/ConfirmModal';
import EditRoomModal from './EditRoomModal';
import { useDeleteRoom } from '@/lib/api/hooks/academic';
import toast from 'react-hot-toast';

interface Props {
  rooms: Room[];
}

export default function RoomsTable({ rooms }: Props) {
  const t = useTranslations('Admin');
  const tRoom = useTranslations('Admin.RoomsTable');
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [editRoom, setEditRoom] = useState<Room | null>(null);

  const deleteRoomMutation = useDeleteRoom();

  const handleDeleteRoom = async () => {
    if (!deleteId) return;
    try {
      await deleteRoomMutation.mutateAsync(deleteId);
      toast.success(tRoom('deleteSuccess'));
      setDeleteId(null);
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message ||
        tRoom('deleteError')
      );
    }
  };

  return (
    <div className="bg-surface-card rounded-2xl overflow-hidden border border-surface-border shadow-sm flex-1 flex flex-col min-h-0">
      <div className="overflow-auto custom-scrollbar flex-1">
        <table className="w-full text-left border-collapse min-w-[750px] relative">
          <thead className="sticky top-0 z-10 bg-surface-input">
            <tr className="text-text-muted text-xs uppercase tracking-wider border-b border-surface-border">
              <th className="py-4 px-6 font-semibold">{t("classRoom")}</th>
              <th className="py-4 px-6 font-semibold">{t("building")}</th>
              <th className="py-4 px-6 font-semibold">{t("gpsCoordinates")}</th>
              <th className="py-4 px-6 font-semibold text-center">{t("radius")}</th>
              <th className="py-4 px-6 font-semibold text-center">{t("classSchedule")}</th>
              <th className="py-4 px-6 font-semibold text-center">{t("status")}</th>
              <th className="py-4 px-6 font-semibold text-right">{t("actions")}</th>
            </tr>
          </thead>
          <tbody>
            {rooms.map((room) => (
              <tr key={room.roomId} className="border-b border-surface-border/50 last:border-0 hover:bg-surface-card-hover trans-color">
                <td className="py-4 px-6">
                  <span className="font-bold text-accent font-heading text-sm">{room.room}</span>
                </td>
                <td className="py-4 px-6">
                  <span className="text-text-primary font-semibold text-sm">{room.building}</span>
                </td>
                <td className="py-4 px-6">
                  <div className="flex items-center gap-2 text-text-secondary text-sm">
                    <PiMapPin className="text-accent" size={14} />
                    <span>{typeof room.latitude === 'number' ? room.latitude.toFixed(6) : room.latitude}, {typeof room.longitude === 'number' ? room.longitude.toFixed(6) : room.longitude}</span>
                  </div>
                </td>
                <td className="py-4 px-6 text-center">
                  <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-medium bg-surface-input border border-surface-border text-text-primary">
                    {room.radius}m
                  </span>
                </td>
                <td className="py-4 px-6 text-center">
                  <span className="text-text-secondary text-sm">{room.schedulesCount ?? 0}</span>
                </td>
                <td className="py-4 px-6 text-center">
                  <span className={clsx(
                    "inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold",
                    room.isActive
                      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                      : "bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20"
                  )}>
                    {room.isActive ? t("activeStatus") : t("inactiveStatus")}
                  </span>
                </td>
                <td className="py-4 px-6 text-right">
                  <div className="flex justify-end gap-2">
                    <button onClick={() => setEditRoom(room)} className="p-2 text-text-muted hover:text-accent hover:bg-accent/10 rounded-xl trans-all">
                      <PiPencil size={16} />
                    </button>
                    <button onClick={() => setDeleteId(room.roomId)} className="p-2 text-text-muted hover:text-red-500 hover:bg-red-500/10 rounded-xl trans-all">
                      <PiTrash size={16} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {rooms.length === 0 && (
              <tr>
                <td colSpan={7} className="py-8 text-center text-text-muted">
                  {tRoom('noRooms')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <EditRoomModal
        isOpen={editRoom !== null}
        onClose={() => setEditRoom(null)}
        room={editRoom}
      />
      <ConfirmModal
        isOpen={deleteId !== null}
        title={tRoom('deleteRoomTitle')}
        message={tRoom('deleteRoomMessage')}
        type="delete"
        onConfirm={handleDeleteRoom}
        onCancel={() => setDeleteId(null)}
      />
    </div>
  );
}
