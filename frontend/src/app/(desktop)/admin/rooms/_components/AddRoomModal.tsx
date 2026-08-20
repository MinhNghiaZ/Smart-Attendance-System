'use client';

import { useState } from 'react';
import { PiX, PiPlus, PiFloppyDisk, PiDoor, PiBuildings, PiMapPin, PiArrowsOut, PiSpinner } from 'react-icons/pi';
import { useTranslations } from 'next-intl';
import toast from 'react-hot-toast';
import { useCreateRoom } from '@/lib/api/hooks/academic';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export default function AddRoomModal({ isOpen, onClose }: Props) {
  const t = useTranslations('Admin.AddRoomModal');
  const tAdmin = useTranslations('Admin');

  const [room, setRoom] = useState('');
  const [building, setBuilding] = useState('');
  const [floor, setFloor] = useState(1);
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [radius, setRadius] = useState(50);

  const createRoomMutation = useCreateRoom();

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!room.trim()) {
      toast.error(t('errorRoomName'));
      return;
    }
    if (!building.trim()) {
      toast.error(t('errorBuilding'));
      return;
    }
    if (!latitude || !longitude) {
      toast.error(t('errorGps'));
      return;
    }

    try {
      await createRoomMutation.mutateAsync({
        room: room.trim().toUpperCase(),
        building: building.trim(),
        floor: Number(floor) || 1,
        latitude: parseFloat(latitude),
        longitude: parseFloat(longitude),
        radius: Number(radius) || 50,
      });
      toast.success(t('createSuccess'));
      setRoom('');
      setBuilding('');
      setLatitude('');
      setLongitude('');
      setRadius(50);
      onClose();
    } catch (err: any) {
      toast.error(
        err.response?.data?.error?.message ||
        err.response?.data?.message ||
        err.message ||
        t('createError')
      );
    }
  };

  return (
    <>
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[90] animate-fade-in" onClick={onClose} />
      
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 pointer-events-none">
        <div className="bg-surface-card w-full max-w-[500px] rounded-3xl shadow-2xl border border-surface-border pointer-events-auto animate-zoom-in flex flex-col overflow-hidden max-h-[90vh]">
          
          <div className="px-6 py-5 flex items-center justify-between border-b border-surface-border shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-accent/10 flex items-center justify-center">
                <PiPlus size={20} className="text-accent" />
              </div>
              <h2 className="font-heading text-xl font-bold text-text-primary">{t('addRoom')}</h2>
            </div>
            <button onClick={onClose} className="p-2 rounded-xl text-text-muted hover:text-text-primary hover:bg-surface-input trans-all">
              <PiX size={20} />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
            <div className="p-6 overflow-y-auto custom-scrollbar flex-1 space-y-5">
              <div>
                <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                  {t('roomName')} <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <PiDoor className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                  <input
                    type="text"
                    required
                    value={room}
                    onChange={e => setRoom(e.target.value.toUpperCase())}
                    placeholder="B4-101..."
                    className="w-full bg-surface-input border border-surface-border rounded-xl pl-11 pr-4 py-3 text-sm text-text-primary outline-none focus:border-accent trans-all uppercase"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div className="col-span-2">
                  <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                    {t('building')} <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <PiBuildings className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                    <input
                      type="text"
                      required
                      value={building}
                      onChange={e => setBuilding(e.target.value)}
                      placeholder={t('buildingPlaceholder')}
                      className="w-full bg-surface-input border border-surface-border rounded-xl pl-11 pr-4 py-3 text-sm text-text-primary outline-none focus:border-accent trans-all"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                    {t('floor')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={floor}
                    onChange={e => setFloor(Number(e.target.value))}
                    className="w-full bg-surface-input border border-surface-border rounded-xl px-4 py-3 text-sm text-text-primary outline-none focus:border-accent trans-all"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                    {t('latitude')} <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <PiMapPin className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                    <input
                      type="number"
                      step="any"
                      required
                      value={latitude}
                      onChange={e => setLatitude(e.target.value)}
                      placeholder="10.880000"
                      className="w-full bg-surface-input border border-surface-border rounded-xl pl-11 pr-4 py-3 text-sm text-text-primary outline-none focus:border-accent trans-all"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                    {t('longitude')} <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <PiMapPin className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                    <input
                      type="number"
                      step="any"
                      required
                      value={longitude}
                      onChange={e => setLongitude(e.target.value)}
                      placeholder="106.800000"
                      className="w-full bg-surface-input border border-surface-border rounded-xl pl-11 pr-4 py-3 text-sm text-text-primary outline-none focus:border-accent trans-all"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                  {t('attendanceRadius')}
                </label>
                <div className="relative">
                  <PiArrowsOut className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                  <input
                    type="number"
                    min="5"
                    max="500"
                    value={radius}
                    onChange={e => setRadius(Number(e.target.value))}
                    placeholder="50"
                    className="w-full bg-surface-input border border-surface-border rounded-xl pl-11 pr-4 py-3 text-sm text-text-primary outline-none focus:border-accent trans-all"
                  />
                </div>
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
                disabled={createRoomMutation.isPending}
                className="flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold text-white trans-all hover:-translate-y-0.5 shadow-lg active:translate-y-0 bg-accent hover:bg-accent-hover disabled:opacity-50"
              >
                {createRoomMutation.isPending ? (
                  <PiSpinner className="animate-spin" size={18} />
                ) : (
                  <PiFloppyDisk size={18} />
                )}
                {t('add')}
              </button>
            </div>
          </form>
          
        </div>
      </div>
    </>
  );
}
