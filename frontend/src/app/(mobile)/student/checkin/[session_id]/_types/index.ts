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
  /** Server trả về kết quả xác thực (client KHÔNG tự kiểm tra) */
  verified: boolean;
  /** Tọa độ GPS raw từ browser */
  latitude: number;
  longitude: number;
  accuracy: number;
  /** Khoảng cách tới phòng học (server tính, trả về cho UI hiển thị) */
  distance: number;
  /** Thông báo từ server */
  message: string;
  
  /** Thông tin check mạng (Campus Wi-Fi / IP Check) */
  networkVerified?: boolean;
  networkIp?: string;
  networkMessage?: string;
}
