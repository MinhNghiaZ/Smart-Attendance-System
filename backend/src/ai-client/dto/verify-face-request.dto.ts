/**
 * Typed request for the AiServiceClient.verifyFace() method.
 */
export interface VerifyFaceRequest {
  /** Raw image buffer (JPEG/PNG) of the cropped 1:1 face frame. */
  readonly imageBuffer: Buffer;

  /** Optional filename hint (used in the multipart form-data content-disposition). */
  readonly filename?: string;
}
