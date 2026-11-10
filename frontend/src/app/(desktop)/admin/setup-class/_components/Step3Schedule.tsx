'use client';

import { useRooms } from '@/lib/api/hooks/academic';
import TimeSelect from '@/components/ui/TimeSelect';
import SearchableSelect from '@/components/ui/SearchableSelect';
import { useState } from 'react';
import { PiPlus, PiTrash } from 'react-icons/pi';
import { useTranslations, useLocale } from 'next-intl';

export interface ScheduleItem {
  id: string;
  roomId: string;
  dayOfWeek: string;
  startTime: string;
  endTime: string;
  startDate?: string;
  endDate?: string;
}

export default function Step3Schedule({ data, update }: { data: any; update: any }) {
  const t = useTranslations('Admin');
  const locale = useLocale();

  const days = [
    { value: 'Monday',    label: t('qsMon') },
    { value: 'Tuesday',   label: t('qsTue') },
    { value: 'Wednesday', label: t('qsWed') },
    { value: 'Thursday',  label: t('qsThu') },
    { value: 'Friday',    label: t('qsFri') },
    { value: 'Saturday',  label: t('qsSat') },
    { value: 'Sunday',    label: t('qsSun') },
  ];

  const [roomSearch, setRoomSearch] = useState('');
  const { data: roomsRes, isLoading } = useRooms(1, 100, roomSearch);
  const rooms = roomsRes?.data || [];

  const schedules: ScheduleItem[] = data.schedules && data.schedules.length > 0
    ? data.schedules
    : [{ id: '1', roomId: data.roomId || '', dayOfWeek: data.dayOfWeek || 'Monday', startTime: data.startTime || '08:00', endTime: data.endTime || '11:00' }];

  const handleUpdateSchedule = (index: number, patch: Partial<ScheduleItem>) => {
    const next = schedules.map((item, i) => i === index ? { ...item, ...patch } : item);
    update({ schedules: next });
  };

  const handleAddSchedule = () => {
    const usedDays = new Set(schedules.map(s => s.dayOfWeek));
    const nextDay = days.find(d => !usedDays.has(d.value))?.value || 'Wednesday';

    const next = [
      ...schedules,
      {
        id: String(Date.now()),
        roomId: schedules[0]?.roomId || '',
        dayOfWeek: nextDay,
        startTime: '13:00',
        endTime: '16:00',
      },
    ];
    update({ schedules: next });
  };

  const handleRemoveSchedule = (index: number) => {
    if (schedules.length <= 1) return;
    const next = schedules.filter((_, i) => i !== index);
    update({ schedules: next });
  };

  return (
    <div className="w-full space-y-4">
      {/* Scrollable list if multiple schedules */}
      <div className="space-y-4 max-h-[360px] overflow-y-auto pr-1 custom-scrollbar">
        {schedules.map((sched, idx) => (
          <div
            key={sched.id || idx}
            className="p-4 bg-surface-input/50 border border-surface-border rounded-xl space-y-3 relative group"
          >
            {/* Header / index */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-5 h-5 rounded-md bg-accent/10 text-accent flex items-center justify-center text-xs font-bold">
                  {idx + 1}
                </div>
                <span className="text-xs font-bold text-text-primary uppercase tracking-wider">
                  {t('qsScheduleIndex', { index: idx + 1 })}
                </span>
              </div>

              {schedules.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleRemoveSchedule(idx)}
                  className="text-text-muted hover:text-red-500 p-1 rounded-lg hover:bg-red-500/10 trans-all"
                  title={t('qsDeleteSchedule')}
                >
                  <PiTrash size={16} />
                </button>
              )}
            </div>

            {/* Grid for Room (col-4) + Day (col-5) + Time (col-3) = 12 cols */}
            <div className="grid grid-cols-12 gap-4 items-end">
              {/* 1. Room Selection — 4 columns */}
              <div className="col-span-4">
                <label className="block text-[11px] uppercase text-text-muted font-bold tracking-wider mb-2">
                  {t('qsRoom')}
                </label>
                <SearchableSelect
                  options={rooms.map(r => ({ value: r.roomId, label: `${r.room} – ${r.building}` }))}
                  value={sched.roomId}
                  onChange={val => handleUpdateSchedule(idx, { roomId: val })}
                  placeholder={t('qsSelectRoom')}
                  searchPlaceholder={t('qsSearchRoom')}
                  onSearchChange={setRoomSearch}
                  isLoading={isLoading}
                />
              </div>

              {/* 2. Day of Week Segmented Toolbar — 5 columns */}
              <div className="col-span-5">
                <label className="block text-[11px] uppercase text-text-muted font-bold tracking-wider mb-2">
                  {t('qsDayOfWeek')}
                </label>
                <div className="h-[46px] bg-surface-input border border-surface-border/80 rounded-xl p-1 flex items-center gap-1 shadow-inner">
                  {days.map(d => {
                    const isSelected = sched.dayOfWeek === d.value;
                    return (
                      <button
                        key={d.value}
                        type="button"
                        onClick={() => handleUpdateSchedule(idx, { dayOfWeek: d.value })}
                        className={`flex-1 h-full rounded-lg text-xs font-bold transition-all flex items-center justify-center
                          ${isSelected
                            ? 'bg-accent text-white shadow-sm scale-[1.02]'
                            : 'text-text-muted hover:text-text-primary hover:bg-surface-card/60'}`}
                      >
                        {d.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3. Time Range (Start & End) — 3 columns */}
              <div className="col-span-3">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] uppercase text-text-muted font-bold tracking-wider mb-2">
                      {t('qsStartTime')}
                    </label>
                    <TimeSelect
                      value={sched.startTime}
                      onChange={val => handleUpdateSchedule(idx, { startTime: val })}
                      placeholder="08:00"
                      showClock={false}
                      className="h-[46px] bg-surface-card text-center font-bold"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase text-text-muted font-bold tracking-wider mb-2">
                      {t('qsEndTime')}
                    </label>
                    <TimeSelect
                      value={sched.endTime}
                      onChange={val => handleUpdateSchedule(idx, { endTime: val })}
                      placeholder="11:00"
                      showClock={false}
                      className="h-[46px] bg-surface-card text-center font-bold"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Date Range: From Date & To Date */}
            <div className="grid grid-cols-2 gap-4 pt-3 border-t border-surface-border/50">
              <div>
                <label className="block text-[11px] uppercase text-text-muted font-bold tracking-wider mb-1.5">
                  {t('AddScheduleModal.scheduleStartDate')} ({locale === 'vi' ? 'Tùy chọn, để trống = học cả kỳ' : 'Optional, default semester start'})
                </label>
                <input
                  type="date"
                  value={sched.startDate || ''}
                  onChange={e => handleUpdateSchedule(idx, { startDate: e.target.value })}
                  className="w-full h-[42px] bg-surface-card border border-surface-border rounded-xl px-3 text-sm text-text-primary outline-none focus:border-accent hover:border-text-muted transition-all shadow-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] uppercase text-text-muted font-bold tracking-wider mb-1.5">
                  {t('AddScheduleModal.scheduleEndDate')} ({locale === 'vi' ? 'Tùy chọn, để trống = học cả kỳ' : 'Optional, default semester end'})
                </label>
                <input
                  type="date"
                  value={sched.endDate || ''}
                  onChange={e => handleUpdateSchedule(idx, { endDate: e.target.value })}
                  className="w-full h-[42px] bg-surface-card border border-surface-border rounded-xl px-3 text-sm text-text-primary outline-none focus:border-accent hover:border-text-muted transition-all shadow-sm"
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Add another schedule button */}
      {schedules.length < 5 && (
        <button
          type="button"
          onClick={handleAddSchedule}
          className="w-full py-2.5 px-4 border border-dashed border-accent/40 rounded-xl text-xs font-semibold text-accent hover:bg-accent/5 hover:border-accent trans-all flex items-center justify-center gap-2"
        >
          <PiPlus size={14} />
          {t('qsAddSchedule')}
        </button>
      )}
    </div>
  );
}
