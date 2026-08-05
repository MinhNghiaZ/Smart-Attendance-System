"use client";
import { PiX, PiPlus, PiFloppyDisk, PiDoor, PiBuildings, PiMapPin, PiArrowsOut } from 'react-icons/pi';
import { useTranslations, useLocale } from 'next-intl';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export default function AddRoomModal({ isOpen, onClose }: Props) {
  const t = useTranslations('Admin');
  const language = useLocale();

  if (!isOpen) return null;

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
              <h2 className="font-heading text-xl font-bold text-text-primary">{language === 'vi' ? 'Thêm Phòng Học' : 'Add Room'}</h2>
            </div>
            <button onClick={onClose} className="p-2 rounded-xl text-text-muted hover:text-text-primary hover:bg-surface-input trans-all">
              <PiX size={20} />
            </button>
          </div>

          <div className="p-6 overflow-y-auto custom-scrollbar flex-1 space-y-5">
            <div>
              <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                {language === 'vi' ? 'Tên phòng' : 'Room Name'}
              </label>
              <div className="relative">
                <PiDoor className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                <input type="text" placeholder="H6-311..." className="w-full bg-surface-input border border-surface-border rounded-xl pl-11 pr-4 py-3 text-sm text-text-primary outline-none focus:border-accent trans-all" />
              </div>
            </div>

            <div>
              <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                {language === 'vi' ? 'Tòa nhà' : 'Building'}
              </label>
              <div className="relative">
                <PiBuildings className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                <input type="text" placeholder="Tòa nhà H6..." className="w-full bg-surface-input border border-surface-border rounded-xl pl-11 pr-4 py-3 text-sm text-text-primary outline-none focus:border-accent trans-all" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                  {language === 'vi' ? 'Vĩ độ' : 'Latitude'}
                </label>
                <div className="relative">
                  <PiMapPin className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                  <input type="number" step="0.000001" placeholder="10.880000" className="w-full bg-surface-input border border-surface-border rounded-xl pl-11 pr-4 py-3 text-sm text-text-primary outline-none focus:border-accent trans-all" />
                </div>
              </div>
              <div>
                <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                  {language === 'vi' ? 'Kinh độ' : 'Longitude'}
                </label>
                <div className="relative">
                  <PiMapPin className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                  <input type="number" step="0.000001" placeholder="106.800000" className="w-full bg-surface-input border border-surface-border rounded-xl pl-11 pr-4 py-3 text-sm text-text-primary outline-none focus:border-accent trans-all" />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                {language === 'vi' ? 'Bán kính điểm danh (m)' : 'Attendance Radius (m)'}
              </label>
              <div className="relative">
                <PiArrowsOut className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                <input type="number" placeholder="50" className="w-full bg-surface-input border border-surface-border rounded-xl pl-11 pr-4 py-3 text-sm text-text-primary outline-none focus:border-accent trans-all" />
              </div>
            </div>
          </div>

          <div className="px-6 py-4 bg-surface-input flex gap-3 justify-end border-t border-surface-border shrink-0">
            <button onClick={onClose} className="px-5 py-2.5 rounded-xl text-sm font-semibold text-text-secondary hover:text-text-primary hover:bg-surface-card border border-transparent hover:border-surface-border trans-all">
              {t('cancel')}
            </button>
            <button className="flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold text-white trans-all hover:-translate-y-0.5 shadow-lg active:translate-y-0 bg-accent hover:bg-accent-hover">
              <PiFloppyDisk size={18} />
              {t('add')}
            </button>
          </div>
          
        </div>
      </div>
    </>
  );
}
