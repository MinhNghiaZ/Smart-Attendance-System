export interface TodaySession {
  session_id: string;
  subject_name: string;
  subject_code: string;
  room_name: string;
  start_time: string; // HH:mm
  end_time: string;   // HH:mm
  status: 'pending' | 'present' | 'late' | 'absent';
}

export interface StudentUser {
  id: string;
  full_name: string;
  student_code: string;
  email: string;
  avatar_initial: string; // first letter of name
}
