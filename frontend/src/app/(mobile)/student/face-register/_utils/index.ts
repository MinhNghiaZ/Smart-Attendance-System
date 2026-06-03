import type { FaceRegisterStep } from '../_types';

/** Danh sách 3 bước chụp ảnh đăng ký khuôn mặt */
export const REGISTER_STEPS: FaceRegisterStep[] = [
  { id: 1, label: 'Khuôn mặt', instruction: 'Hãy nhìn thẳng vào camera' },
];

/** Thời gian giả lập chụp ảnh (ms) */
export const CAPTURE_DELAY_MS = 800;
