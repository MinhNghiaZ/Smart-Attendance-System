import type { IconType } from 'react-icons';

export interface LecturerStatCard {
  title: string;
  value: string;
  icon: IconType;
  gradient: string;
  shadowColor: string;
}

export interface TodayClassItem {
  id: string;
  name: string;
  room: string;
  time: string;
  attendance: string;
  status: 'ongoing' | 'upcoming' | 'completed';
  progress: number;
  sessionId: string;
}
