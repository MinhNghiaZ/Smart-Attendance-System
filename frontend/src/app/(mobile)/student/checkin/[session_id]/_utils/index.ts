import type { SessionInfo, FaceResult, LocationResult } from '../_types';

export const MOCK_SESSION: SessionInfo = {
  session_id: '1',
  subject_name: 'Lập trình Web',
  room_name: 'A301',
  start_time: '07:30',
  end_time: '09:30',
};

export function simulateFaceVerify(): Promise<FaceResult> {
  return new Promise((resolve) => {
    setTimeout(() => {
      resolve({
        verified: true,
        confidence: 0.98,
        message: 'Khuôn mặt hợp lệ',
      });
    }, 2000);
  });
}

// Giả lập tọa độ của trường đại học Quốc tế Miền Đông (EIU)
export const CLASSROOM_COORDS = {
  latitude: 11.053074,
  longitude: 106.667233,
};

export const MAX_DISTANCE_METERS = 500;
