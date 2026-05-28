export type CheckinStep = 'face' | 'location' | 'success';

export interface SessionInfo {
  session_id: string;
  subject_name: string;
  room_name: string;
  start_time: string;
  end_time: string;
}

export interface FaceResult {
  verified: boolean;
  confidence: number;
  message: string;
}

export interface LocationResult {
  verified: boolean;
  latitude: number;
  longitude: number;
  accuracy: number;
  address: string;
  distance: number;
  withinRange: boolean;
}
