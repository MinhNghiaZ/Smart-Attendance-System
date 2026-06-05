"use client";
import { useState } from 'react';
import { PiPlus, PiMagnifyingGlass } from 'react-icons/pi';
import { MOCK_ROOMS } from './_utils';
import RoomsTable from './_components/RoomsTable';
import { useLanguage } from '@/context/LanguageContext';

export default function RoomsPage() {
  const { t, language } = useLanguage();
  const [searchQuery, setSearchQuery] = useState('');

  const filteredRooms = MOCK_ROOMS.filter(r => 
    r.room.toLowerCase().includes(searchQuery.toLowerCase()) || 
    r.building.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="p-4 sm:p-8 space-y-8 animate-fade-in">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-heading font-bold text-text-primary">{t("adminRoomsTitle")}</h1>
          <p className="text-text-secondary mt-1">{t("adminRoomsSubtitle")}</p>
        </div>
        
        <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
          <div className="relative group">
            <PiMagnifyingGlass className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted group-focus-within:text-accent trans-color" size={20} />
            <input 
              type="text" 
              placeholder={t("searchRoomPlaceholder")}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full sm:w-64 pl-11 pr-4 py-2.5 rounded-2xl bg-surface-input border border-surface-border/50 text-sm text-text-primary focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent trans-all"
            />
          </div>
          <button className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl font-semibold text-sm trans-all active:scale-95 bg-accent text-white hover:bg-accent-hover shadow-lg hover:shadow-accent/25">
            <PiPlus size={18} />
            <span>{t("addRoom")}</span>
          </button>
        </div>
      </div>

      <div className="animate-fade-in-up">
        <RoomsTable rooms={filteredRooms} />
      </div>
    </div>
  );
}
