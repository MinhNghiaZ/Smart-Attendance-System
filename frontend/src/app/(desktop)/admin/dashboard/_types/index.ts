import type { IconType } from 'react-icons';

export interface StatCard {
  title: string;
  value: string;
  icon: IconType;
  gradient: string;
  shadowColor: string;
}

export interface ClassItem {
  id: string;
  name: string;
  room: string;
  lecturer: string;
  attendance: string;
  schedule: string;
  time: string;
  status: string;
  progress: number;
}
