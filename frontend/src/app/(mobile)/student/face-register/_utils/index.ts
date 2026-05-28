import type { FaceRegisterStep } from '../_types';

/** Danh sách 3 bước chụp ảnh đăng ký khuôn mặt */
export const REGISTER_STEPS: FaceRegisterStep[] = [
  { id: 1, label: 'Nhìn thẳng', instruction: 'Bước 1: Nhìn thẳng vào camera' },
  { id: 2, label: 'Nghiêng trái', instruction: 'Bước 2: Nghiêng đầu sang trái' },
  { id: 3, label: 'Nghiêng phải', instruction: 'Bước 3: Nghiêng đầu sang phải' },
];

/** Thời gian giả lập chụp ảnh (ms) */
export const CAPTURE_DELAY_MS = 800;
