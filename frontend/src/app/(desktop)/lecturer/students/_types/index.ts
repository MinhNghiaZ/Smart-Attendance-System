export interface LecturerStudent {
  enrollmentId?: string;
  sectionId?: string;
  id: string;
  mssv: string;
  name: string;
  email: string;
  avatar: string;
  className: string;
  classId: string;
  faceRegistered: boolean;
  attendanceRate: number;
  isActive: boolean;
  faceDeleteRequested?: boolean;
}
