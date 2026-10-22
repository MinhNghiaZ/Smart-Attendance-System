/**
 * Structured bounding box of the detected face, as returned by FastAPI.
 */
export interface FaceBBox {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

/**
 * Successful response from POST /api/faces/verify on the FastAPI AI service.
 *
 * The `embedding` is a 512-dimensional ArcFace vector (float[]).
 * NestJS converts it to a pgvector literal for PostgreSQL comparison.
 */
export interface VerifyFaceResponse {
  /** True if liveness passed (or FAS is disabled in the AI service). */
  readonly isReal: boolean;

  /** Anti-spoof real-face probability [0.0, 1.0]. */
  readonly realScore: number;

  /** Anti-spoof fake-face probability [0.0, 1.0]. */
  readonly fakeScore: number;

  /** Mask probability [0.0, 1.0] from MobileNetV2 ONNX classifier. */
  readonly maskScore: number;

  /** Sunglasses probability [0.0, 1.0]. */
  readonly sunglassesScore: number;

  /**
   * 512-dimensional ArcFace embedding vector.
   * Serialised to '[v1,v2,...,v512]' for pgvector comparison via $queryRaw.
   */
  readonly embedding: number[];

  /** Bounding box of the detected face in the submitted image. */
  readonly bbox: FaceBBox;
}
