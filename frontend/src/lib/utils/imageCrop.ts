import { BoundingBox } from '@mediapipe/tasks-vision';

/**
 * Cắt khuôn mặt từ video gốc thành một bức ảnh hình vuông (1:1) xung quanh khuôn mặt.
 * Hỗ trợ tự động lật ảnh (mirror) vì thường camera trước sẽ bị ngược.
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
  paddingRatio: number = 1.0, // Tăng padding mặc định lên 1.0 (100%) để AI Backend dễ nhận diện hơn
  mirror: boolean = true
): string | null {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx || !video.videoWidth) return null;

  let { originX, originY, width, height } = boundingBox;
  
  const videoW = video.videoWidth;
  const videoH = video.videoHeight;

  // MediaPipe FaceDetector sometimes returns normalized coordinates (0..1)
  // If width is less than 1.0 (and video is much larger), it's normalized.
  if (width > 0 && width <= 1.0 && videoW > 10) {
    originX *= videoW;
    originY *= videoH;
    width *= videoW;
    height *= videoH;
  }
  
  // Tính toán tâm của khuôn mặt
  const centerX = originX + width / 2;
  const centerY = originY + height / 2;
  
  // Kích thước cạnh hình vuông mong muốn
  const faceSize = Math.max(width, height);
  const cropSize = faceSize * (1 + paddingRatio);
  
  // Giới hạn cropSize không vượt quá kích thước nhỏ nhất của video
  const actualCropSize = Math.min(cropSize, Math.min(videoW, videoH));
  
  // Đảm bảo không bị lố ra ngoài viền (clamping)
  let sourceX = centerX - actualCropSize / 2;
  let sourceY = centerY - actualCropSize / 2;
  
  if (sourceX < 0) sourceX = 0;
  if (sourceY < 0) sourceY = 0;
  if (sourceX + actualCropSize > videoW) sourceX = videoW - actualCropSize;
  if (sourceY + actualCropSize > videoH) sourceY = videoH - actualCropSize;
  
  // Thiết lập canvas 1:1, cố định đầu ra tối đa 400x400 để nhẹ (tiết kiệm băng thông)
  const outputSize = 400; 
  canvas.width = outputSize;
  canvas.height = outputSize;
  
  // Vẽ màu nền trắng tránh nền đen trong JPEG nếu có lỗi
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, outputSize, outputSize);

  // Xử lý mirror (lật ngang)
  if (mirror) {
    ctx.translate(outputSize, 0);
    ctx.scale(-1, 1);
  }

  // Vẽ hình từ video sang canvas
  ctx.drawImage(
    video,
    sourceX, sourceY, actualCropSize, actualCropSize,
    0, 0, outputSize, outputSize
  );

  // Xuất ra base64 jpeg chất lượng 85%
  return canvas.toDataURL('image/jpeg', 0.85);
}
