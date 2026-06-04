import type { SessionInfo } from '../_types';

export const MOCK_SESSION: SessionInfo = {
  session_id: '1',
  subject_name: 'Lập trình Web',
  room_name: 'A301',
  start_time: '07:30',
  end_time: '09:30',
};

/**
 * Giả lập API call gửi GPS lên server để xác thực vị trí.
 * Server sẽ tự lấy tọa độ phòng học từ DB và tính khoảng cách (Haversine).
 * Client KHÔNG ĐƯỢC biết tọa độ phòng hay bán kính cho phép.
 *
 * Khi kết nối API thật: thay bằng fetch('/api/attendance/verify-location', ...)
 */
export function simulateLocationVerify(
  latitude: number,
  longitude: number,
  accuracy: number,
  sessionId: string,
): Promise<{
  verified: boolean;
  distance: number;
  message: string;
}> {
  return new Promise((resolve) => {
    setTimeout(() => {
      // Mock response giả lập từ server
      // Trong production, server sẽ trả kết quả thật
      resolve({
        verified: true,
        distance: 45,
        message: 'Vị trí hợp lệ',
      });
    }, 1500);
  });
}
