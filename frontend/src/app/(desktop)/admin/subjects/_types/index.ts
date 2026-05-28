export interface Subject {
  id: string;
  name: string;
  code: string;
  credit: number;
  sectionsCount: number;
}

export interface Semester {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
}
