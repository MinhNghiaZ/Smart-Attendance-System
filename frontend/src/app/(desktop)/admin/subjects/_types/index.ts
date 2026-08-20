export interface Subject {
  subjectId: string;
  name: string;
  code: string;
  credit: number;
  sectionsCount: number;
  description?: string | null;
  isActive: boolean;
}

export interface Semester {
  semesterId: string;
  semesterName: string;
  semesterStartDate: string;
  semesterEndDate: string;
  isActive: boolean;
  status?: 'active' | 'upcoming' | 'closed' | 'inactive';
}
