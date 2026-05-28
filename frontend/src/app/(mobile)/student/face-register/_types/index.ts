/** Một bước trong quy trình đăng ký khuôn mặt */
export interface FaceRegisterStep {
  id: number;
  label: string;
  instruction: string;
}

/** Trạng thái chung của toàn bộ luồng đăng ký */
export interface FaceRegisterState {
  capturedSteps: number[];
  isCapturing: boolean;
  isComplete: boolean;
}
