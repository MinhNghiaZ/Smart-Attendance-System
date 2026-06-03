export interface CameraErrorDetail {
  title: string;
  description: string;
  iconType: 'permission' | 'hardware' | 'busy' | 'unknown';
}

export function parseCameraError(error: string | DOMException): CameraErrorDetail {
  let errorName = '';
  
  if (typeof error === 'string') {
    errorName = error;
  } else if (error && error.name) {
    errorName = error.name;
  }

  switch (errorName) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
      return {
        title: 'Chưa cấp quyền Camera',
        description: 'Bạn đã từ chối quyền hoặc trình duyệt đang chặn máy ảnh. Vui lòng vào Cài đặt (hoặc bấm biểu tượng ổ khóa) để cho phép quyền Camera.',
        iconType: 'permission',
      };
      
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return {
        title: 'Không tìm thấy Camera',
        description: 'Hệ thống không tìm thấy máy ảnh trên thiết bị này. Vui lòng kiểm tra lại thiết bị hoặc kết nối của webcam.',
        iconType: 'hardware',
      };
      
    case 'NotReadableError':
    case 'TrackStartError':
      return {
        title: 'Camera đang bị chiếm dụng',
        description: 'Máy ảnh đang được sử dụng bởi ứng dụng khác (Zalo, Meet, Gọi điện...). Vui lòng tắt các ứng dụng đó và thử lại.',
        iconType: 'busy',
      };
      
    case 'OverconstrainedError':
    case 'ConstraintNotSatisfiedError':
      return {
        title: 'Thông số không hỗ trợ',
        description: 'Độ phân giải yêu cầu không được thiết bị này hỗ trợ.',
        iconType: 'hardware',
      };
      
    case 'SecurityError':
      return {
        title: 'Lỗi bảo mật trình duyệt',
        description: 'Tính năng Camera bị vô hiệu hoá. Yêu cầu kết nối HTTPS an toàn.',
        iconType: 'permission',
      };
      
    case 'AbortError':
      return {
        title: 'Lỗi máy ảnh cục bộ',
        description: 'Hệ điều hành không thể duy trì kết nối với máy ảnh. Vui lòng khởi động lại trình duyệt.',
        iconType: 'hardware',
      };
      
    default:
      return {
        title: 'Lỗi không xác định',
        description: `Máy ảnh gặp sự cố bất ngờ. (${errorName || 'Unknown Error'})`,
        iconType: 'unknown',
      };
  }
}
