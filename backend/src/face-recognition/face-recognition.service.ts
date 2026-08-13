import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { RedisService } from '../redis/redis.service';
import { OrthogonalTransformService } from '../common/crypto/orthogonal-transform.service';
import { FaceMatchResultDto } from './dto/face-match-result.dto';
import { formatVectorForPg } from './utils/vector.utils';

/**
 * Raw row returned by the 1:1 verification $queryRaw.
 * The distance is a Postgres DOUBLE PRECISION; Prisma returns it as a number.
 */
interface VerifyQueryRow {
  studentId: string;
  distance: number;
}

/**
 * Default minimum cosine similarity when system_configurations has no entry.
 * Chuẩn hóa 0.65 (65%) - mức cân bằng tối ưu giữa độ chính xác nhận diện và bảo mật sinh trắc học.
 */
const DEFAULT_MIN_CONFIDENCE = 0.65;



/**
 * Redis cache key prefix for system configuration values.
 * TTL: 5 minutes — safe for an infrequently changed config value.
 */
const CONFIG_CACHE_TTL_SECONDS = 300;
const CONFIG_CACHE_KEY = 'config:face_recognition.min_confidence';

/**
 * FaceRecognitionService — native pgvector 1:1 face verification.
 *
 * All vector operations use Prisma $queryRaw / $executeRaw because
 * `student_profile.face_embedding` is declared as Unsupported("vector(512)")
 * in schema.prisma and is therefore omitted from the generated Prisma Client types.
 *
 * Orthogonal Transform Encapsulation
 * ────────────────────────────────────
 * OrthogonalTransformService is injected here and applied internally.
 * All callers (BiometricsService, AttendanceProcessor) pass RAW embeddings.
 * This ensures:
 *   - stored embeddings are always in transformed space (M × e_raw)
 *   - query embeddings are transformed before pgvector comparison
 *   - callers never hold or manipulate the secret matrix directly
 *
 * Index note: 1:1 verification filters on student_id (Primary Key, B-Tree index).
 * The Cosine distance operator (<=>) runs in-memory on the single matched row.
 * The HNSW index (student_profile_face_embedding_hnsw_idx) is preserved for
 * future 1:N nearest-neighbour searches.
 */
@Injectable()
export class FaceRecognitionService {
  private readonly logger = new Logger(FaceRecognitionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly transform: OrthogonalTransformService,
  ) {}


  // ── Threshold resolution ────────────────────────────────────────────────────

  /**
   * Resolves the face_recognition.min_confidence threshold.
   *
   * Resolution order:
   *   1. Redis cache (key: config:face_recognition.min_confidence, TTL 5m)
   *   2. system_configurations DB row (config_id = 'face_recognition.min_confidence')
   *   3. Hard-coded default: 0.85
   *
   * @param override  Optional caller-supplied threshold (skips cache + DB).
   */
  async resolveMinConfidence(override?: number): Promise<number> {
    if (override !== undefined) return override;

    // 1. Redis cache hit
    const cached = await this.redis.get(CONFIG_CACHE_KEY);
    if (cached !== null) {
      const parsed = parseFloat(cached);
      if (Number.isFinite(parsed)) return parsed;
    }

    // 2. DB lookup
    const row = await this.prisma.systemConfiguration.findUnique({
      where: { configId: 'face_recognition.min_confidence' },
      select: { configValue: true },
    });

    const value =
      row?.configValue !== null && row?.configValue !== undefined
        ? parseFloat(row.configValue)
        : DEFAULT_MIN_CONFIDENCE;

    const resolved = Number.isFinite(value) ? value : DEFAULT_MIN_CONFIDENCE;

    // 3. Back-fill cache
    await this.redis.set(
      CONFIG_CACHE_KEY,
      String(resolved),
      CONFIG_CACHE_TTL_SECONDS,
    );

    return resolved;
  }

  // ── 1:1 Verification ───────────────────────────────────────────────────────

  /**
   * Compare a query embedding against the registered face embedding for a
   * specific student using pgvector Cosine distance.
   *
   * The raw query embedding is transformed via OrthogonalTransformService
   * before comparison. This is identical to how the stored embedding was
   * transformed at registration time, preserving cosine distance exactly.
   *
   * Uses the B-Tree primary key index on student_id for O(1) row lookup.
   * Distance is calculated in-memory on the single matched row.
   *
   * @param studentId         UUID of the student to verify.
   * @param rawQueryEmbedding 512-dimensional ArcFace vector from the AI service (un-transformed).
   * @param overrideThreshold Optional threshold override (bypasses DB / cache).
   */
  async verifyStudentFace(
    studentId: string,
    rawQueryEmbedding: number[],
    overrideThreshold?: number,
  ): Promise<FaceMatchResultDto> {
    // Apply secret orthogonal transformation: e'_query = M × e_raw_query
    // Both stored and query vectors are in the same transformed space.
    const transformedQuery = this.transform.transform(rawQueryEmbedding);
    const vectorStr = formatVectorForPg(transformedQuery);
    const minConfidence = await this.resolveMinConfidence(overrideThreshold);

    this.logger.log(
      `[FaceVerify] 🔍 Starting face match for student ${studentId} | Required Threshold: ${(minConfidence * 100).toFixed(1)}% (${minConfidence})`,
    );

    // $queryRaw with tagged template — Prisma sanitises all interpolated params
    const rows = await this.prisma.$queryRaw<VerifyQueryRow[]>`
      SELECT
        student_id::text                              AS "studentId",
        (face_embedding <=> ${vectorStr}::vector)     AS "distance"
      FROM student_profile
      WHERE student_id = ${studentId}::uuid
        AND face_embedding IS NOT NULL
    `;

    // Student has no registered face embedding
    if (rows.length === 0) {
      this.logger.warn(
        `[FaceVerify] ❌ FAILED: Student ${studentId} has NO registered face embedding in database!`,
      );
      return new FaceMatchResultDto({
        studentId,
        isMatch: false,
        distance: null,
        similarity: null,
        minConfidenceThreshold: minConfidence,
        failureReason: 'NOT_REGISTERED',
      });
    }

    const distance = Number(rows[0].distance);
    const similarity = 1 - distance;
    const isMatch = similarity >= minConfidence;

    this.logger.log(
      `[FaceVerify] 📊 Match Result: distance=${distance.toFixed(4)} | similarity=${(similarity * 100).toFixed(2)}% (${similarity.toFixed(4)}) | threshold=${(minConfidence * 100).toFixed(1)}% | isMatch=${isMatch ? '✅ YES (PASSED)' : '❌ NO (REJECTED - LOW_SIMILARITY)'}`,
    );

    return new FaceMatchResultDto({
      studentId,
      isMatch,
      distance,
      similarity,
      minConfidenceThreshold: minConfidence,
      failureReason: isMatch ? undefined : 'LOW_SIMILARITY',
    });

  }

  // ── Biometric Profile Registration ─────────────────────────────────────────

  /**
   * Store or update a student's face embedding in student_profile.
   *
   * The raw embedding is transformed via OrthogonalTransformService before
   * storage. Callers always pass the raw embedding from the AI service.
   *
   * Uses a single $executeRaw statement to atomically update both the pgvector
   * column (Unsupported — omitted by Prisma Client) and ordinary metadata
   * columns in one round-trip.
   *
   * @param studentId          UUID of the student.
   * @param rawEmbedding       512-dimensional ArcFace vector (un-transformed).
   * @param metadata           Optional biometric image metadata to persist.
   * @throws {Error}           If the studentId does not exist in student_profile.
   */
  async registerStudentFace(
    studentId: string,
    rawEmbedding: number[],
    metadata?: {
      encryptedImagePath: string;
      imageMimeType: string;
      imageSizeBytes: number;
      matrixVersion?: number;
    },
  ): Promise<void> {
    // Apply secret orthogonal transformation: e' = M × e_raw
    const transformedEmbedding = this.transform.transform(rawEmbedding);
    const vectorStr = formatVectorForPg(transformedEmbedding);

    this.logger.log(`Registering face embedding for student ${studentId}`);

    const matrixVersion = metadata?.matrixVersion ?? 1;
    const now = new Date();

    let affectedRows: number;

    if (metadata) {
      // Update face_embedding + all biometric metadata in a single raw query
      // to avoid two round-trips and guarantee atomic row state.
      affectedRows = await this.prisma.$executeRaw`
        UPDATE student_profile
        SET
          face_embedding       = ${vectorStr}::vector,
          encrypted_image_path = ${metadata.encryptedImagePath},
          image_mime_type      = ${metadata.imageMimeType},
          image_size_bytes     = ${metadata.imageSizeBytes},
          matrix_version       = ${matrixVersion},
          registered_at        = COALESCE(registered_at, ${now}),
          updated_at           = ${now}
        WHERE student_id = ${studentId}::uuid
      `;
    } else {
      // Embedding-only update (no image metadata) — preserves existing metadata.
      affectedRows = await this.prisma.$executeRaw`
        UPDATE student_profile
        SET
          face_embedding = ${vectorStr}::vector,
          matrix_version = ${matrixVersion},
          updated_at     = ${now}
        WHERE student_id = ${studentId}::uuid
      `;
    }

    if (affectedRows === 0) {
      throw new Error(
        `student_profile row not found for student_id=${studentId}`,
      );
    }

    this.logger.log(`Face embedding registered for student ${studentId}`);
  }
}
