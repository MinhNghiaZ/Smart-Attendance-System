/**
 * FaceMatchResultDto — returned by FaceRecognitionService.verifyStudentFace().
 */
export class FaceMatchResultDto {
  /** The student ID that was queried. */
  readonly studentId: string;

  /**
   * Whether the face match passed the minimum confidence threshold.
   * true  = similarity >= minConfidenceThreshold (attendance can be marked present).
   * false = similarity < threshold OR no embedding registered.
   */
  readonly isMatch: boolean;

  /**
   * Raw Cosine distance returned by pgvector (<=> operator).
   * Range [0, 2]. Null when no embedding is registered for the student.
   */
  readonly distance: number | null;

  /**
   * Cosine Similarity = 1 - distance.
   * Range [-1, 1]; higher is better. Null when no embedding is registered.
   */
  readonly similarity: number | null;

  /**
   * The minimum_confidence threshold value that was applied.
   * Loaded from system_configurations (key: face_recognition.min_confidence).
   * Default: 0.85.
   */
  readonly minConfidenceThreshold: number;

  /**
   * Human-readable reason when isMatch is false.
   * 'NOT_REGISTERED' | 'LOW_SIMILARITY' | undefined (when isMatch is true).
   */
  readonly failureReason?: 'NOT_REGISTERED' | 'LOW_SIMILARITY';

  constructor(data: {
    studentId: string;
    isMatch: boolean;
    distance: number | null;
    similarity: number | null;
    minConfidenceThreshold: number;
    failureReason?: 'NOT_REGISTERED' | 'LOW_SIMILARITY';
  }) {
    this.studentId = data.studentId;
    this.isMatch = data.isMatch;
    this.distance = data.distance;
    this.similarity = data.similarity;
    this.minConfidenceThreshold = data.minConfidenceThreshold;
    this.failureReason = data.failureReason;
  }
}
