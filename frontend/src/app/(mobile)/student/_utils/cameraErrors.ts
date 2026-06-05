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
        title: isVi ? 'Chưa cấp quyền Camera' : 'Camera Permission Denied',
        description: isVi
          ? 'Bạn đã từ chối quyền hoặc trình duyệt đang chặn máy ảnh. Vui lòng vào Cài đặt (hoặc bấm biểu tượng ổ khóa) để cho phép quyền Camera.'
          : 'You have denied access or the browser is blocking the camera. Please go to Settings (or click the lock icon) to allow camera permission.',
        iconType: 'permission',
      };
      
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return {
        title: isVi ? 'Không tìm thấy Camera' : 'Camera Not Found',
        description: isVi
          ? 'Hệ thống không tìm thấy máy ảnh trên thiết bị này. Vui lòng kiểm tra lại thiết bị hoặc kết nối của webcam.'
          : 'No camera detected on this device. Please verify your device settings or webcam connection.',
        iconType: 'hardware',
      };
      
    case 'NotReadableError':
    case 'TrackStartError':
      return {
        title: isVi ? 'Camera đang bị chiếm dụng' : 'Camera Already in Use',
        description: isVi
          ? 'Máy ảnh đang được sử dụng bởi ứng dụng khác (Zalo, Meet, Gọi điện...). Vui lòng tắt các ứng dụng đó và thử lại.'
          : 'The camera is currently used by another application. Please close those apps and try again.',
        iconType: 'busy',
      };
      
    case 'OverconstrainedError':
    case 'ConstraintNotSatisfiedError':
      return {
        title: isVi ? 'Thông số không hỗ trợ' : 'Constraints Not Supported',
        description: isVi
          ? 'Độ phân giải yêu cầu không được thiết bị này hỗ trợ.'
          : 'The requested camera resolution is not supported by this device.',
        iconType: 'hardware',
      };
      
    case 'SecurityError':
      return {
        title: isVi ? 'Lỗi bảo mật trình duyệt' : 'Browser Security Error',
        description: isVi
          ? 'Tính năng Camera bị vô hiệu hoá. Yêu cầu kết nối HTTPS an toàn.'
          : 'Camera access is disabled. An HTTPS secure connection is required.',
        iconType: 'permission',
      };
      
    case 'AbortError':
      return {
        title: isVi ? 'Lỗi máy ảnh cục bộ' : 'Local Camera Error',
        description: isVi
          ? 'Hệ điều hành không thể duy trì kết nối với máy ảnh. Vui lòng khởi động lại trình duyệt.'
          : 'The operating system lost connection to the camera. Please restart your browser.',
        iconType: 'hardware',
      };
      
    default:
      return {
        title: isVi ? 'Lỗi không xác định' : 'Unknown Camera Error',
        description: isVi
          ? `Máy ảnh gặp sự cố bất ngờ. (${errorName || 'Unknown Error'})`
          : `An unexpected camera error occurred. (${errorName || 'Unknown Error'})`,
        iconType: 'unknown',
      };
  }
}
