import type { VerifyFaceRequest } from '../dto/verify-face-request.dto';
import type { VerifyFaceResponse } from '../dto/verify-face-response.dto';

/**
 * Abstraction over the FastAPI AI service client.
 *
 * Extracting this interface allows the AttendanceProcessor (and any future
 * consumers) to depend on a contract rather than a concrete HTTP implementation,
 * making unit testing trivial via mock providers.
 */
export interface IAiServiceClient {
  /**
   * Submit a face image to the AI service for liveness detection and
   * ArcFace embedding extraction.
   *
   * Calls POST /api/faces/verify on the FastAPI container.
   *
   * @throws {NoFaceDetectedException}       No face found in the image.
   * @throws {MultipleFacesDetectedException} More than one face in the image.
   * @throws {LivenessFailedException}        Anti-spoof check rejected the frame.
   * @throws {AiServiceUnavailableException}  Transient infrastructure failure (retryable).
   */
  verifyFace(request: VerifyFaceRequest): Promise<VerifyFaceResponse>;
}

export const AI_SERVICE_CLIENT = Symbol('IAiServiceClient');
