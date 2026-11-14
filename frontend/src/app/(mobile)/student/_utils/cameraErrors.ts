export interface CameraErrorDetail {
  title: string;
  description: string;
  iconType: 'permission' | 'hardware' | 'busy' | 'unknown';
}

export function parseCameraError(error: string | DOMException, lang: 'vi' | 'en' = 'vi'): CameraErrorDetail {
  let errorName = '';

  if (typeof error === 'string') {
    errorName = error;
  } else if (error && error.name) {
    errorName = error.name;
  }

  const isVi = lang === 'vi';

  switch (errorName) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
      return {
        title: isVi ? 'Chưa cấp quyền camera' : 'Camera Access Denied',
        description: isVi
          ? 'Trình duyệt đang chặn quyền truy cập camera. Hãy bấm biểu tượng ổ khóa trên thanh địa chỉ hoặc vào Cài đặt để cho phép.'
          : 'Camera access is blocked by your browser. Click the lock icon in the address bar or open Settings to allow camera access.',
        iconType: 'permission',
      };

    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return {
        title: isVi ? 'Không tìm thấy camera' : 'No Camera Found',
        description: isVi
          ? 'Không tìm thấy camera trên thiết bị này. Hãy kiểm tra lại kết nối camera hoặc thử trên thiết bị khác.'
          : 'No camera was found on this device. Please check your camera connection or try another device.',
        iconType: 'hardware',
      };

    case 'NotReadableError':
    case 'TrackStartError':
      return {
        title: isVi ? 'Camera đang bận' : 'Camera in Use',
        description: isVi
          ? 'Camera đang được ứng dụng khác sử dụng (Zalo, Meet, cuộc gọi...). Hãy đóng ứng dụng đó rồi thử lại.'
          : 'Your camera is being used by another app. Close other apps using the camera and try again.',
        iconType: 'busy',
      };

    case 'OverconstrainedError':
    case 'ConstraintNotSatisfiedError':
      return {
        title: isVi ? 'Độ phân giải không tương thích' : 'Unsupported Camera Resolution',
        description: isVi
          ? 'Camera của thiết bị không hỗ trợ cấu hình hình ảnh hiện tại.'
          : 'Your device camera does not support the required video settings.',
        iconType: 'hardware',
      };

    case 'SecurityError':
      return {
        title: isVi ? 'Yêu cầu kết nối an toàn (HTTPS)' : 'HTTPS Required for Camera',
        description: isVi
          ? 'Trình duyệt chỉ cho phép mở camera trên kết nối HTTPS an toàn.'
          : 'Your browser requires a secure HTTPS connection to access the camera.',
        iconType: 'permission',
      };

    case 'AbortError':
      return {
        title: isVi ? 'Mất kết nối camera' : 'Camera Connection Interrupted',
        description: isVi
          ? 'Kết nối với camera bị gián đoạn. Hãy tải lại trang hoặc khởi động lại trình duyệt.'
          : 'Connection to the camera was interrupted. Please reload the page or restart your browser.',
        iconType: 'hardware',
      };

    default:
      return {
        title: isVi ? 'Không thể mở camera' : 'Camera Error',
        description: isVi
          ? `Không thể khởi động camera (${errorName || 'Lỗi không xác định'}). Hãy tải lại trang và thử lại.`
          : `Could not start the camera (${errorName || 'Unknown error'}). Please reload the page and try again.`,
        iconType: 'unknown',
      };
  }
}
