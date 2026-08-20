'use client';

import { useState, useEffect } from 'react';
import { PiX, PiPencilSimple, PiFloppyDisk, PiSpinner, PiMapPin, PiBuilding, PiArrowsOut, PiCheckSquare, PiXSquare } from 'react-icons/pi';
import { useTranslations } from 'next-intl';
import toast from 'react-hot-toast';
import { useUpdateRoom } from '@/lib/api/hooks/academic';
import { Room } from '@/lib/types/api';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  room: Room | null;
}

export default function EditRoomModal({ isOpen, onClose, room }: Props) {
  const t = useTranslations('Admin.EditRoomModal');
  const tRoom = useTranslations('Admin.AddRoomModal'); // Fallback for similar keys
  
  const [roomName, setRoomName] = useState('');
  const [building, setBuilding] = useState('');
  const [floor, setFloor] = useState<number>(1);
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [radius, setRadius] = useState<number>(50);
  const [isActive, setIsActive] = useState(true);

  const updateRoomMutation = useUpdateRoom();

  useEffect(() => {
    if (room && isOpen) {
      setRoomName(room.room || '');
      setBuilding(room.building || '');
      setFloor(room.floor || 1);
      setLatitude(room.latitude?.toString() || '');
      setLongitude(room.longitude?.toString() || '');
      setRadius(room.radius || 50);
      setIsActive(room.isActive !== false); // Default to true if undefined
    }
  }, [room, isOpen]);

  if (!isOpen || !room) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateRoomMutation.mutateAsync({
        roomId: room.roomId,
        data: {
          room: roomName.trim(),
          building: building.trim(),
          floor: Number(floor),
          latitude: Number(latitude),
          longitude: Number(longitude),
          radius: Number(radius),
          isActive: isActive,
        },
      });
      toast.success(t('success'));
      onClose();
    } catch (err: any) {
      toast.error(
        err.response?.data?.error?.message ||
        err.response?.data?.message ||
        err.message ||
        t('error')
      );
    }
  };

  return (
    <>
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[90] animate-fade-in" onClick={onClose} />
      
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 pointer-events-none">
        <div className="bg-surface-card w-full max-w-[600px] rounded-3xl shadow-2xl border border-surface-border pointer-events-auto animate-zoom-in flex flex-col overflow-hidden max-h-[90vh]">
          
          <div className="px-6 py-5 flex items-center justify-between border-b border-surface-border shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-accent/10 flex items-center justify-center">
                <PiPencilSimple size={20} className="text-accent" />
              </div>
              <h2 className="font-heading text-xl font-bold text-text-primary">{t('title')}</h2>
            </div>
            <button onClick={onClose} className="p-2 rounded-xl text-text-muted hover:text-text-primary hover:bg-surface-input trans-all">
              <PiX size={20} />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
            <div className="p-6 overflow-y-auto custom-scrollbar flex-1 space-y-5">
              <div className="grid grid-cols-2 gap-5">
                <div>
                  <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                    {tRoom('roomName')} <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={roomName}
                    onChange={(e) => setRoomName(e.target.value)}
                    className="w-full bg-surface-input border border-surface-border rounded-xl px-4 py-3 text-sm text-text-primary outline-none focus:border-accent trans-all"
                  />
                </div>
                <div>
                  <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                    {t('floor')} <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    value={floor}
                    onChange={(e) => setFloor(Number(e.target.value))}
                    className="w-full bg-surface-input border border-surface-border rounded-xl px-4 py-3 text-sm text-text-primary outline-none focus:border-accent trans-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                  {tRoom('building')} <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <PiBuilding className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                  <input
                    type="text"
                    required
                    value={building}
                    onChange={(e) => setBuilding(e.target.value)}
                    className="w-full bg-surface-input border border-surface-border rounded-xl pl-11 pr-4 py-3 text-sm text-text-primary outline-none focus:border-accent trans-all"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-5">
                <div>
                  <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                    {tRoom('latitude')} <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <PiMapPin className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                    <input
                      type="number"
                      step="any"
                      required
                      value={latitude}
                      onChange={(e) => setLatitude(e.target.value)}
                      className="w-full bg-surface-input border border-surface-border rounded-xl pl-11 pr-4 py-3 text-sm text-text-primary outline-none focus:border-accent trans-all"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                    {tRoom('longitude')} <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <PiMapPin className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                    <input
                      type="number"
                      step="any"
                      required
                      value={longitude}
                      onChange={(e) => setLongitude(e.target.value)}
                      className="w-full bg-surface-input border border-surface-border rounded-xl pl-11 pr-4 py-3 text-sm text-text-primary outline-none focus:border-accent trans-all"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                  {tRoom('attendanceRadius')} <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <PiArrowsOut className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                  <input
                    type="number"
                    min="10"
                    required
                    value={radius}
                    onChange={(e) => setRadius(Number(e.target.value))}
                    className="w-full bg-surface-input border border-surface-border rounded-xl pl-11 pr-4 py-3 text-sm text-text-primary outline-none focus:border-accent trans-all"
                  />
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setIsActive(!isActive)}
                  className="flex items-center gap-3 text-sm font-semibold text-text-primary"
                >
                  {isActive ? (
                    <PiCheckSquare size={24} className="text-emerald-500" />
                  ) : (
                    <PiXSquare size={24} className="text-text-muted" />
                  )}
                  {t('activeStatus')}
                </button>
              </div>
            </div>

            <div className="px-6 py-4 bg-surface-input flex gap-3 justify-end border-t border-surface-border shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-xl text-sm font-semibold text-text-secondary hover:text-text-primary hover:bg-surface-card border border-transparent hover:border-surface-border trans-all"
              >
                {t('cancel')}
              </button>
              <button
                type="submit"
                disabled={updateRoomMutation.isPending}
                className="flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold text-white trans-all hover:-translate-y-0.5 shadow-lg active:translate-y-0 bg-accent hover:bg-accent-hover disabled:opacity-50"
              >
                {updateRoomMutation.isPending ? (
                  <PiSpinner className="animate-spin" size={18} />
                ) : (
                  <PiFloppyDisk size={18} />
                )}
                {t('save')}
              </button>
            </div>
          </form>
          
        </div>
      </div>
    </>
  );
}
