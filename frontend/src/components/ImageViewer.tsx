"use client";

import { PiXCircleFill } from 'react-icons/pi';
import { useLocale } from 'next-intl';

interface Props {
  attendanceId: string;
  onClose: () => void;
}

export default function ImageViewer({ attendanceId, onClose }: Props) {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || '/api';
  const locale = useLocale();
  const fallbackLabel = locale === 'en' ? 'No photo available' : 'Không tìm thấy ảnh';

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={onClose}>
      <div className="relative bg-white dark:bg-surface-card rounded-2xl max-w-sm w-full p-2 shadow-2xl flex flex-col items-center" onClick={e => e.stopPropagation()}>
        <button onClick={onClose} className="absolute -top-3 -right-3 text-white hover:text-red-400 bg-black/50 rounded-full trans-all z-[110] cursor-pointer">
          <PiXCircleFill size={32} />
        </button>
        <div className="w-full aspect-square rounded-xl overflow-hidden bg-gray-100 dark:bg-gray-800 flex items-center justify-center relative">
          <img 
            src={`${apiUrl}/attendance/${attendanceId}/image`}
            alt={locale === 'en' ? 'Check-in photo' : 'Ảnh điểm danh'}
            className="w-full h-full object-cover"
            crossOrigin="use-credentials"
            onError={(e) => {
              (e.target as HTMLImageElement).src = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="160" height="100" viewBox="0 0 160 100"><text x="80" y="50" dominant-baseline="middle" text-anchor="middle" font-family="sans-serif" font-size="11" fill="gray">${encodeURIComponent(fallbackLabel)}</text></svg>`;
            }}
          />
        </div>
      </div>
    </div>
  );
}
