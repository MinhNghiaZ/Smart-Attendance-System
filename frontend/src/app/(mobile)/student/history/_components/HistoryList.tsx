'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { PiUserFocus, PiMapPin, PiPencilSimple, PiTray } from 'react-icons/pi';
import type { AttendanceRecord, FilterStatus } from '../_types';
import { getStatusConfig, filterRecords, FILTER_TABS } from '../_utils';
import { useLanguage } from '@/context/LanguageContext';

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
  const { t, language } = useLanguage();

  const getTabLabel = (key: string) => {
    switch (key) {
      case 'all': return language === 'vi' ? 'Tất cả' : 'All';
      case 'present': return t('status_present');
      case 'late': return language === 'vi' ? 'Trễ' : 'Late';
      case 'absent': return language === 'vi' ? 'Vắng' : 'Absent';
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
                : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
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
            className="flex flex-col items-center justify-center py-16 text-gray-400"
          >
            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-gray-50 mb-4">
              <PiTray className="h-10 w-10 text-gray-300" />
            </div>
            <p className="text-sm font-medium text-gray-400">{t("noData")}</p>
            <p className="text-xs text-gray-300 mt-1">{t("noAttendanceRecord")}</p>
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
  const { t, language } = useLanguage();
  const statusConfig = getStatusConfig(record.status);

  const getMethodInfo = (method: AttendanceRecord['method']) => {
    switch (method) {
      case 'face_recognition': return { icon: PiUserFocus, label: language === 'vi' ? 'Nhận diện khuôn mặt' : 'Face Recognition' };
      case 'location': return { icon: PiMapPin, label: language === 'vi' ? 'Vị trí' : 'Location' };
      case 'manual': return { icon: PiPencilSimple, label: language === 'vi' ? 'Thủ công' : 'Manual' };
      default: return { icon: PiUserFocus, label: method };
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'present': return t('status_present');
      case 'late': return t('status_late');
      case 'absent': return t('status_absent');
      case 'excused': return t('status_excused');
      default: return status;
    }
  };

  const getSubjectNameText = (name: string) => {
    if (language === 'vi') return name;
    const dict: Record<string, string> = {
      'Lập trình Web': 'Web Programming',
      'Cơ sở dữ liệu': 'Database Systems',
      'Trí tuệ nhân tạo': 'Artificial Intelligence',
      'Mạng máy tính': 'Computer Networks',
    };
    return dict[name] || name;
  };

  const methodInfo = getMethodInfo(record.method);
  const MethodIcon = methodInfo.icon;

  return (
    <motion.div
      variants={itemVariants}
      layout
      className="rounded-2xl bg-white p-4 shadow-sm border border-gray-100 active:scale-[0.98] transition-transform"
    >
      <div className="flex items-start justify-between gap-3">
        {/* Left: Subject info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="text-[15px] font-bold text-gray-900 truncate">
              {getSubjectNameText(record.subject_name)}
            </h3>
          </div>
          <p className="text-xs text-gray-400 font-medium mt-0.5">
            {record.subject_code}
          </p>
          <div className="flex items-center gap-3 mt-2">
            <span className="text-xs text-gray-500">{record.date}</span>
            <span className="text-xs text-gray-400">•</span>
            <span className="text-xs text-gray-500">{record.time}</span>
            <span className="text-xs text-gray-400">•</span>
            <span className="flex items-center gap-1 text-xs text-gray-400" title={methodInfo.label}>
              <MethodIcon className="h-3.5 w-3.5" />
            </span>
          </div>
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
  );
}
