"use client";
import { PiPencil, PiTrash, PiMapPin } from 'react-icons/pi';
import type { Room } from '../_types';
import { useLanguage } from '@/context/LanguageContext';

interface Props {
  rooms: Room[];
}

export default function RoomsTable({ rooms }: Props) {
  const { t, language } = useLanguage();

  return (
    <div className="bg-surface-card rounded-[20px] overflow-hidden border border-surface-border/50">
      <div className="overflow-x-auto custom-scrollbar">
        <table className="w-full text-left border-collapse min-w-[700px]">
          <thead>
            <tr className="bg-surface-input text-text-muted text-xs uppercase tracking-wider border-b border-surface-border">
              <th className="py-4 px-6 font-semibold">{t("classRoom")}</th>
              <th className="py-4 px-6 font-semibold">{t("building")}</th>
              <th className="py-4 px-6 font-semibold">{t("gpsCoordinates")}</th>
              <th className="py-4 px-6 font-semibold text-center">{t("radius")}</th>
              <th className="py-4 px-6 font-semibold text-center">{t("classSchedule")}</th>
              <th className="py-4 px-6 font-semibold text-right">{t("actions")}</th>
            </tr>
          </thead>
          <tbody>
            {rooms.map((room) => (
              <tr key={room.id} className="border-b border-surface-border/50 last:border-0 hover:bg-surface-card-hover trans-color">
                <td className="py-4 px-6">
                  <span className="font-bold text-accent font-heading text-sm">{room.room}</span>
                </td>
                <td className="py-4 px-6">
                  <span className="text-text-primary font-semibold text-sm">{room.building}</span>
                </td>
                <td className="py-4 px-6">
                  <div className="flex items-center gap-2 text-text-secondary text-sm">
                    <PiMapPin className="text-accent" size={14} />
                    <span>{room.latitude.toFixed(6)}, {room.longitude.toFixed(6)}</span>
                  </div>
                </td>
                <td className="py-4 px-6 text-center">
                  <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-medium bg-surface-input border border-surface-border text-text-primary">
                    {room.radius}m
                  </span>
                </td>
                <td className="py-4 px-6 text-center">
                  <span className="text-text-secondary text-sm">{room.schedulesCount}</span>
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
