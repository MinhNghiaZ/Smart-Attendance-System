import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * Thrown when the AI service finds no face in the submitted image.
 * Maps to FastAPI HTTP 400 / error_code: NO_FACE_DETECTED.
 * Non-retryable — the same image will always produce the same result.
 */
export class NoFaceDetectedException extends HttpException {
  constructor() {
    super(
      'No face detected in the submitted image',
      HttpStatus.UNPROCESSABLE_ENTITY,
    );
  }
}

/**
 * Thrown when the AI service detects more than one face.
 * Maps to FastAPI HTTP 400 / error_code: MULTIPLE_FACES_DETECTED.
 * Non-retryable.
 */
export class MultipleFacesDetectedException extends HttpException {
  constructor() {
    super(
      'Multiple faces detected — exactly one face is required for check-in',
      HttpStatus.UNPROCESSABLE_ENTITY,
    );
  }
}

/**
 * Thrown when the anti-spoof model rejects the frame as a fake (printed photo,
 * phone screen, mask, etc.).
 * Maps to FastAPI HTTP 403 / error_code: SPOOF_DETECTED.
 * Non-retryable — retrying the same spoofed image is pointless.
 */
export class LivenessFailedException extends HttpException {
  constructor(readonly realScore: number) {
    super(
      `Liveness check failed — spoof detected (real_score=${realScore.toFixed(4)})`,
      HttpStatus.FORBIDDEN,
    );
  }
}

/**
 * Thrown when mask detection identifies that the user is wearing a face mask
 * during biometric face registration.
 * Non-retryable — user must remove mask.
 */
export class MaskDetectedException extends HttpException {
  constructor(readonly maskScore: number = 1.0) {
    super(
      {
        code: 'MASK_DETECTED',
        errorCode: 'MASK_DETECTED',
        message:
          'Phát hiện khẩu trang. Vui lòng tháo khẩu trang trước khi chụp ảnh.',
        details: { maskScore },
      },
      HttpStatus.BAD_REQUEST,
    );
  }
}

/**
 * Thrown when the AI service is unreachable, returns HTTP 5xx, or the request
 * times out.  This is the only retryable AI-client exception.
 *
 * The BullMQ AttendanceProcessor will catch this and allow the job to retry
 * via the configured exponential backoff strategy.
 */
/**
 * Thrown when occlusion detection identifies sunglasses or dark eye covering
 * during biometric face registration or check-in.
 * Non-retryable — user must remove sunglasses.
 */
export class SunglassesDetectedException extends HttpException {
  constructor(readonly sunglassesScore: number = 1.0) {
    super(
      {
        code: 'SUNGLASSES_DETECTED',
        errorCode: 'SUNGLASSES_DETECTED',
        message:
          'Phát hiện kính râm. Vui lòng tháo kính râm trước khi chụp ảnh.',
        details: { sunglassesScore },
      },
      HttpStatus.BAD_REQUEST,
    );
  }
}

export class AiServiceUnavailableException extends Error {
  constructor(readonly cause?: Error) {
    super(
      cause
        ? `AI service unavailable: ${cause.message}`
        : 'AI service unavailable: connection failed',
    );
    this.name = 'AiServiceUnavailableException';
  }
}

/** Non-retryable image quality failure; shared by registration and check-in. */
export class FaceNotFrontalException extends HttpException {
  constructor() {
    super({ code: 'FACE_NOT_FRONTAL', errorCode: 'FACE_NOT_FRONTAL',
      message: 'Vui lòng nhìn thẳng vào camera và giữ đầu ngay ngắn.',
    }, HttpStatus.BAD_REQUEST);
  }
}
