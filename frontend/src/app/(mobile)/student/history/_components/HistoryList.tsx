"use client";

import { motion, AnimatePresence } from 'framer-motion';
import { PiUserFocus, PiMapPin, PiPencilSimple, PiTray, PiImageDuotone, PiNavigationArrow } from 'react-icons/pi';
import type { AttendanceRecord, FilterStatus } from '../_types';
import { getStatusConfig, filterRecords, FILTER_TABS } from '../_utils';
import { useTranslations, useLocale } from 'next-intl';
import { useState } from 'react';
import ImageViewer from '@/components/ImageViewer';

interface HistoryListProps {
  records: AttendanceRecord[];
  filter: FilterStatus;
  onFilterChange: (filter: FilterStatus) => void;
}

const listVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.06 },
  },
};

const itemVariants: any = {
  hidden: { opacity: 0, y: 16, scale: 0.98 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.35, ease: 'easeOut' },
  },
  exit: {
    opacity: 0,
    y: -8,
    scale: 0.98,
    transition: { duration: 0.2 },
  },
};

export default function HistoryList({ records, filter, onFilterChange }: HistoryListProps) {
  const filteredRecords = filterRecords(records, filter);
  const language = useLocale();
  const tCommon = useTranslations('Common');
  const tStudent = useTranslations('Student');

  const getTabLabel = (key: string) => {
    switch (key) {
      case 'all': return tStudent('HistoryList.tabAll');
      case 'present': return tCommon('status_present');
      case 'late': return tStudent('HistoryList.tabLate');
      case 'absent': return tStudent('HistoryList.tabAbsent');
      default: return key;
    }
  };

  return (
    <div className="px-4 pt-5 pb-4">
      {/* Filter Tabs */}
      <div className="flex gap-2 mb-4 overflow-x-auto no-scrollbar">
        {FILTER_TABS.map((tab) => (
          <button
            key={tab.key}
            onClick={() => onFilterChange(tab.key)}
            className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition-all duration-200 ${
              filter === tab.key
                ? 'bg-gradient-to-r from-[#2563eb] to-[#1d4ed8] text-white shadow-md shadow-blue-200/50'
                : 'bg-surface-input text-text-muted hover:bg-surface-card-hover'
            }`}
          >
            {getTabLabel(tab.key)}
          </button>
        ))}
      </div>

      {/* Records List */}
      <AnimatePresence mode="wait">
        {filteredRecords.length === 0 ? (
          <motion.div
            key="empty"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            className="flex flex-col items-center justify-center py-16 text-text-secondary"
          >
            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-surface-input mb-4">
              <PiTray className="h-10 w-10 text-text-muted" />
            </div>
            <p className="text-sm font-medium text-text-secondary">{tStudent("HistoryList.noData")}</p>
            <p className="text-xs text-text-muted mt-1">{tStudent("HistoryList.noAttendanceRecord")}</p>
          </motion.div>
        ) : (
          <motion.div
            key={filter}
            variants={listVariants}
            initial="hidden"
            animate="visible"
            className="space-y-3"
          >
            {filteredRecords.map((record) => (
              <AttendanceCard key={record.id} record={record} />
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function AttendanceCard({ record }: { record: AttendanceRecord }) {
  const tCommon = useTranslations('Common');
  const tStudent = useTranslations('Student');
  const statusConfig = getStatusConfig(record.status);
  const [showPhoto, setShowPhoto] = useState(false);

  const getMethodInfo = (method: AttendanceRecord['method']) => {
    switch (method) {
      case 'face_recognition': return { icon: PiUserFocus, label: tStudent('HistoryList.methodFace') };
      case 'location': return { icon: PiMapPin, label: tStudent('HistoryList.methodLocation') };
      case 'manual': return { icon: PiPencilSimple, label: tStudent('HistoryList.methodManual') };
      default: return { icon: PiUserFocus, label: method };
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'present': return tCommon('status_present');
      case 'late': return tCommon('status_late');
      case 'absent': return tCommon('status_absent');
      case 'excused': return tCommon('status_excused');
      default: return status;
    }
  };

  const methodInfo = getMethodInfo(record.method);
  const MethodIcon = methodInfo.icon;

  return (
    <>
      <motion.div
        variants={itemVariants}
        layout
        className="rounded-2xl bg-surface-card p-4 shadow-sm border border-surface-border active:scale-[0.98] transition-transform trans-color"
      >
        <div className="flex items-start justify-between gap-3">
          {/* Left: Subject info */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-[15px] font-bold text-text-primary truncate">
                {record.subject_name}
              </h3>
            </div>
            <p className="text-xs text-text-secondary font-medium mt-0.5">
              {record.subject_code}
            </p>
            <div className="flex items-center gap-3 mt-2">
              <span className="text-xs text-text-muted">{record.date}</span>
              <span className="text-xs text-text-secondary">•</span>
              <span className="text-xs text-text-muted">{record.time}</span>
              <span className="text-xs text-text-secondary">•</span>
              <span className="flex items-center gap-1 text-xs text-text-muted" title={methodInfo.label}>
                <MethodIcon className="h-3.5 w-3.5" />
              </span>
            </div>
            {record.method === 'face_recognition' && (
              <button 
                onClick={() => setShowPhoto(true)}
                className="mt-2.5 flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-500/10 px-2.5 py-1 rounded-md w-fit hover:bg-blue-100 dark:hover:bg-blue-500/20 trans-color"
              >
                <PiImageDuotone size={14} /> {tStudent('HistoryList.viewPhoto')}
              </button>
            )}
            {/* GPS Warning Badge (nhỏ màu vàng khi GPS chưa chuẩn xác) */}
            {(record.status === 'present' || record.status === 'late') &&
              record.note &&
              (record.note.includes('OUT_OF_RANGE') || record.note.includes('GPS_MISSING')) && (
              <div
                title={tStudent('HistoryList.gpsWarningTooltip')}
                className="mt-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 text-[11px] font-bold"
              >
                <PiNavigationArrow className="h-3 w-3 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>{tStudent('HistoryList.gpsWarning')}</span>
              </div>
            )}
          </div>

          {/* Right: Status badge */}
          <div
            className={`shrink-0 flex items-center gap-1.5 rounded-full px-3 py-1.5 ${statusConfig.bgColor} border ${statusConfig.borderColor}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${statusConfig.dotColor}`} />
            <span className={`text-xs font-semibold ${statusConfig.color}`}>
              {getStatusLabel(record.status)}
            </span>
          </div>
        </div>
      </motion.div>
      {showPhoto && <ImageViewer attendanceId={record.id} onClose={() => setShowPhoto(false)} />}
    </>
  );
}
