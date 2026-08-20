'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import { PiX, PiPlus, PiFloppyDisk, PiMapPin, PiClock, PiCalendarBlank, PiSpinner } from 'react-icons/pi';
import { useTranslations } from 'next-intl';
import { useRooms } from '@/lib/api/hooks/academic';
import { useClassDetails, useCreateSectionSchedule } from '@/lib/api/hooks/classes';
import SearchableSelect from '@/components/ui/SearchableSelect';
import toast from 'react-hot-toast';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  classId?: string;
}

export default function AddScheduleModal({ isOpen, onClose, classId: propClassId }: Props) {
  const params = useParams();
  const classId = propClassId || (params?.id as string);
  const t = useTranslations('Admin.AddScheduleModal');
  
  const [roomSearch, setRoomSearch] = useState('');
  const [selectedRoom, setSelectedRoom] = useState('');
  const [selectedDay, setSelectedDay] = useState('Monday');
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('11:00');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const { data: roomsData, isLoading: isLoadingRooms } = useRooms(1, 100, roomSearch);
  const { data: classDetails } = useClassDetails(classId);
  const createScheduleMutation = useCreateSectionSchedule();

  const rooms = roomsData?.data || [];

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRoom) {
      toast.error(t('errorRoom'));
      return;
    }
    if (!startTime || !endTime) {
      toast.error(t('errorTime'));
      return;
    }

    // Default dates from semester if not manually picked
    let sDate = startDate;
    let eDate = endDate;
    if (!sDate && (classDetails as any)?.semester?.semesterStartDate) {
      sDate = (classDetails as any).semester.semesterStartDate.split('T')[0];
    }
    if (!eDate && (classDetails as any)?.semester?.semesterEndDate) {
      eDate = (classDetails as any).semester.semesterEndDate.split('T')[0];
    }

    if (!sDate || !eDate) {
      toast.error(t('errorSemesterDate'));
      return;
    }

    try {
      await createScheduleMutation.mutateAsync({
        sectionId: classId,
        roomId: selectedRoom,
        dayOfWeek: selectedDay,
        startTime,
        endTime,
        startDate: sDate,
        endDate: eDate,
      });
      toast.success(t('createSuccess'));
      setSelectedRoom('');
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
        <div className="bg-surface-card w-full max-w-[500px] rounded-3xl shadow-2xl border border-surface-border pointer-events-auto animate-zoom-in flex flex-col max-h-[90vh] overflow-visible">
          
          <div className="px-6 py-5 flex items-center justify-between border-b border-surface-border shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-accent/10 flex items-center justify-center">
                <PiPlus size={20} className="text-accent" />
              </div>
              <h2 className="font-heading text-xl font-bold text-text-primary">{t('title')}</h2>
            </div>
            <button onClick={onClose} className="p-2 rounded-xl text-text-muted hover:text-text-primary hover:bg-surface-input trans-all">
              <PiX size={20} />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-visible">
            <div className="p-6 flex-1 space-y-5 overflow-visible">
              <div>
                <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                  {t('room')} <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <PiMapPin className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                  <SearchableSelect
                    options={rooms.map(room => ({ value: room.roomId, label: `${room.room} - ${room.building}` }))}
                    value={selectedRoom}
                    onChange={setSelectedRoom}
                    onSearchChange={setRoomSearch}
                    isLoading={isLoadingRooms}
                    placeholder={t('selectRoomPlaceholder')}
                    searchPlaceholder={t('searchRoomPlaceholder')}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                  {t('dayOfWeek')} <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <PiCalendarBlank className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                  <select
                    value={selectedDay}
                    onChange={e => setSelectedDay(e.target.value)}
                    className="w-full bg-surface-input border border-surface-border rounded-xl pl-11 pr-4 py-3 text-sm text-text-primary outline-none focus:border-accent trans-all appearance-none cursor-pointer"
                  >
                    <option value="Monday">{t('day_Monday')}</option>
                    <option value="Tuesday">{t('day_Tuesday')}</option>
                    <option value="Wednesday">{t('day_Wednesday')}</option>
                    <option value="Thursday">{t('day_Thursday')}</option>
                    <option value="Friday">{t('day_Friday')}</option>
                    <option value="Saturday">{t('day_Saturday')}</option>
                    <option value="Sunday">{t('day_Sunday')}</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                    {t('startTime')} <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <PiClock className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                    <input
                      type="text"
                      placeholder="08:00"
                      maxLength={5}
                      required
                      value={startTime}
                      onChange={e => setStartTime(e.target.value)}
                      className="w-full bg-surface-input border border-surface-border rounded-xl pl-11 pr-4 py-3 text-sm font-mono font-bold text-text-primary outline-none focus:border-accent trans-all"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                    {t('endTime')} <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <PiClock className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                    <input
                      type="text"
                      placeholder="11:00"
                      maxLength={5}
                      required
                      value={endTime}
                      onChange={e => setEndTime(e.target.value)}
                      className="w-full bg-surface-input border border-surface-border rounded-xl pl-11 pr-4 py-3 text-sm font-mono font-bold text-text-primary outline-none focus:border-accent trans-all"
                    />
                  </div>
                </div>
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                    {t('scheduleStartDate')}
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={e => setStartDate(e.target.value)}
                    className="w-full bg-surface-input border border-surface-border rounded-xl px-4 py-3 text-sm text-text-primary outline-none focus:border-accent trans-all"
                  />
                </div>
                <div>
                  <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                    {t('scheduleEndDate')}
                  </label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={e => setEndDate(e.target.value)}
                    className="w-full bg-surface-input border border-surface-border rounded-xl px-4 py-3 text-sm text-text-primary outline-none focus:border-accent trans-all"
                  />
                </div>
              </div>
            </div>

            <div className="px-6 py-4 bg-surface-input flex gap-3 justify-end border-t border-surface-border shrink-0 rounded-b-3xl">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-xl text-sm font-semibold text-text-secondary hover:text-text-primary hover:bg-surface-card border border-transparent hover:border-surface-border trans-all"
              >
                {t('cancel')}
              </button>
              <button
                type="submit"
                disabled={createScheduleMutation.isPending}
                className="flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold text-white trans-all hover:-translate-y-0.5 shadow-lg active:translate-y-0 bg-accent hover:bg-accent-hover disabled:opacity-50"
              >
                {createScheduleMutation.isPending ? (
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
