export interface TodaySession {
  sessionId: string;
  subjectName: string;
  subjectCode: string;
  roomName: string;
  startTime: string; // HH:mm
  endTime: string;   // HH:mm
  attendanceStatus: 'pending' | 'present' | 'late' | 'absent' | 'excused';
  checkedInAt: string | null;
  validations: {
    networkEnabled: boolean;
    gpsEnabled: boolean;
    faceEnabled: boolean;
  };
}

export interface StudentUser {
  id: string;
  full_name: string;
  student_code: string;
  email: string;
  avatar_initial: string; // first letter of name
}
