import { BoundingBox } from '@mediapipe/tasks-vision';

export const MIN_FACE_CROP_PADDING = 1.1;

/**
 * Cắt khuôn mặt từ video gốc thành một bức ảnh hình vuông (1:1) xung quanh khuôn mặt.
 * Hỗ trợ tự động lật ảnh (mirror) vì thường camera trước sẽ bị ngược.
 *
 * Khi người dùng đưa mặt lại quá gần khiến vùng đệm mong muốn (cropSize) lớn hơn
 * chiều rộng/cao của video gốc, hàm sẽ tự động giữ nguyên tỷ lệ khuôn mặt ~45-50%
 * ở tâm khung 400x400 và lấp vùng biên bằng nền mờ tự nhiên từ chính khung hình,
 * giúp InsightFace (SCRFD) và MiniFASNetV2 ở Backend luôn nhận diện chính xác.
 *
 * @param video Element video nguồn
 * @param boundingBox Box chứa khuôn mặt do MediaPipe trả về
 * @param paddingRatio Tỷ lệ phần trăm mở rộng khung hình (VD: 1.0 = tăng kích thước lên 100%)
 * @param mirror Có lật ngang ảnh không (mặc định: true đối với camera trước)
 * @returns Chuỗi base64 của ảnh JPEG
 */
export function cropFaceToSquare(
  video: HTMLVideoElement,
  boundingBox: BoundingBox,
  paddingRatio: number | 'camera-frame' = 1.0,
  mirror: boolean = true
): string | null {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx || !video.videoWidth || !video.videoHeight) return null;

  let { originX, originY, width, height } = boundingBox;

  const videoW = video.videoWidth;
  const videoH = video.videoHeight;

  // MediaPipe FaceDetector sometimes returns normalized coordinates (0..1)
  if (width > 0 && width <= 1.0 && videoW > 10) {
    originX *= videoW;
    originY *= videoH;
    width *= videoW;
    height *= videoH;
  }

  // Dịch nhẹ tâm Y lên trên (0.44 thay vì 0.5) để lấy trọn vùng trán & tóc
  // vì boundingBox của MediaPipe BlazeFace chỉ bắt đầu từ ngang chân mày.
  const centerX = originX + width / 2;
  const centerY = originY + height * 0.44;

  // Kích thước cạnh hình vuông mong muốn (tối thiểu 2.1x kích thước box của MediaPipe)
  const faceSize = Math.max(width, height);
  const minEdge = Math.min(videoW, videoH);
  // Preserve face size relative to the camera's short edge during check-in.
  const cropSize = paddingRatio === 'camera-frame'
    ? minEdge
    : faceSize * (1 + Math.max(paddingRatio, MIN_FACE_CROP_PADDING));

  // Giới hạn vùng lấy mẫu thực tế từ video không vượt quá kích thước nhỏ nhất của video
  const actualCropSize = Math.min(cropSize, minEdge);

  // Đảm bảo không bị lố ra ngoài viền (clamping)
  let sourceX = centerX - actualCropSize / 2;
  let sourceY = centerY - actualCropSize / 2;

  if (sourceX < 0) sourceX = 0;
  if (sourceY < 0) sourceY = 0;
  if (sourceX + actualCropSize > videoW) sourceX = videoW - actualCropSize;
  if (sourceY + actualCropSize > videoH) sourceY = videoH - actualCropSize;

  // Thiết lập canvas 1:1, cố định đầu ra 400x400 để nhẹ (tiết kiệm băng thông)
  const outputSize = 400;
  canvas.width = outputSize;
  canvas.height = outputSize;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, outputSize, outputSize);

  if (mirror) {
    ctx.translate(outputSize, 0);
    ctx.scale(-1, 1);
  }

  if (cropSize > minEdge) {
    // Trường hợp mặt quá gần khiến cropSize vượt quá khung hình video:
    // 1. Vẽ lớp nền mờ lấy từ chính khung hình để tạo biên tự nhiên (không có viền trắng/đen gắt)
    ctx.filter = 'blur(14px)';
    ctx.drawImage(
      video,
      sourceX,
      sourceY,
      actualCropSize,
      actualCropSize,
      0,
      0,
      outputSize,
      outputSize
    );
    ctx.filter = 'none';

    // 2. Vẽ khung hình thật thu nhỏ đúng tỷ lệ ở chính giữa để khuôn mặt không bị phóng to tràn khung
    const scaleRatio = Math.max(0.6, minEdge / cropSize);
    const destSize = Math.round(outputSize * scaleRatio);
    const destOffset = Math.round((outputSize - destSize) / 2);

    ctx.drawImage(
      video,
      sourceX,
      sourceY,
      actualCropSize,
      actualCropSize,
      destOffset,
      destOffset,
      destSize,
      destSize
    );
  } else {
    ctx.drawImage(
      video,
      sourceX,
      sourceY,
      actualCropSize,
      actualCropSize,
      0,
      0,
      outputSize,
      outputSize
    );
  }

  return canvas.toDataURL('image/jpeg', 0.85);
}
