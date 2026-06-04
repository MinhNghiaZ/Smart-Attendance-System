/**
 * VirtualCameraGuard — Phát hiện virtual camera devices.
 *
 * ⚠️ SECURITY: Virtual camera (OBS, ManyCam, ...) cho phép attacker phát
 * video quay sẵn qua browser camera, bypass cả MediaPipe face detection
 * lẫn MiniFASNetV2 anti-spoofing (vì video giữ nguyên texture gốc).
 *
 * Lớp bảo vệ này quét `navigator.mediaDevices.enumerateDevices()`
 * để tìm thiết bị có tên chứa từ khóa virtual camera phổ biến.
 *
 * Hạn chế:
 * - Attacker có thể rename virtual camera device (cần kỹ năng cao).
 * - Một số phần mềm ít phổ biến có thể không nằm trong blacklist.
 * - Phải kết hợp với server-side liveness check để bảo vệ toàn diện.
 */

/** Danh sách từ khóa blacklist — cập nhật khi phát hiện phần mềm mới */
const VIRTUAL_CAMERA_KEYWORDS = [
  // Phần mềm streaming / virtual camera phổ biến
  'obs',
  'obs virtual',
  'obs-camera',
  'virtual camera',
  'virtualcam',
  'manycam',
  'camtwist',
  'xsplit',
  'xsplit vcam',
  'snap camera',
  'snapcamera',
  'chromacam',
  'mmhmm',
  'prism',
  'prism live',
  'e2esoft',
  'e2esoft vcam',
  'droidcam',
  'iriun',
  'epoccam',
  'camo',
  'newtek ndi',
  'ndi',
  'avatarify',
  'facerig',
  'animaze',
  // Từ khóa chung
  'virtual',
  'fake',
  'emulated',
  'simulated',
];

export interface VirtualCameraCheckResult {
  /** Có phát hiện virtual camera hay không */
  isVirtual: boolean;
  /** Tên thiết bị bị nghi ngờ (nếu có) */
  suspiciousDeviceName: string | null;
  /** Từ khóa khớp (nếu có) */
  matchedKeyword: string | null;
  /** Tổng số video devices tìm thấy */
  totalVideoDevices: number;
}

/**
 * Kiểm tra stream hiện tại có phải virtual camera không.
 * Ưu tiên kiểm tra stream label trước, sau đó check toàn bộ devices.
 */
export async function checkForVirtualCamera(
  stream?: MediaStream | null
): Promise<VirtualCameraCheckResult> {
  const emptyResult: VirtualCameraCheckResult = {
    isVirtual: false,
    suspiciousDeviceName: null,
    matchedKeyword: null,
    totalVideoDevices: 0,
  };

  // 1. Kiểm tra stream label (nhanh nhất, chính xác nhất)
  if (stream) {
    const videoTracks = stream.getVideoTracks();
    for (const track of videoTracks) {
      const label = track.label.toLowerCase();
      const matched = VIRTUAL_CAMERA_KEYWORDS.find((kw) => label.includes(kw));
      if (matched) {
        return {
          isVirtual: true,
          suspiciousDeviceName: track.label,
          matchedKeyword: matched,
          totalVideoDevices: -1, // Chưa enumerate
        };
      }
    }
  }

  // 2. Enumerate tất cả video devices
  try {
    if (!navigator.mediaDevices?.enumerateDevices) {
      return emptyResult;
    }

    const devices = await navigator.mediaDevices.enumerateDevices();
    const videoDevices = devices.filter((d) => d.kind === 'videoinput');

    for (const device of videoDevices) {
      const label = device.label.toLowerCase();
      if (!label) continue; // Label trống = chưa cấp quyền, bỏ qua

      const matched = VIRTUAL_CAMERA_KEYWORDS.find((kw) => label.includes(kw));
      if (matched) {
        return {
          isVirtual: true,
          suspiciousDeviceName: device.label,
          matchedKeyword: matched,
          totalVideoDevices: videoDevices.length,
        };
      }
    }

    return {
      ...emptyResult,
      totalVideoDevices: videoDevices.length,
    };
  } catch (err) {
    console.warn('[VirtualCameraGuard] enumerateDevices failed:', err);
    return emptyResult;
  }
}

/**
 * Kiểm tra nhanh — chỉ check stream label, không enumerate.
 * Dùng khi cần check real-time mà không muốn tốn async overhead.
 */
export function checkStreamLabel(stream: MediaStream): {
  isVirtual: boolean;
  deviceName: string;
} {
  const videoTracks = stream.getVideoTracks();
  if (videoTracks.length === 0) {
    return { isVirtual: false, deviceName: '' };
  }

  const label = videoTracks[0].label;
  const lowerLabel = label.toLowerCase();
  const matched = VIRTUAL_CAMERA_KEYWORDS.find((kw) => lowerLabel.includes(kw));

  return {
    isVirtual: !!matched,
    deviceName: label,
  };
}
