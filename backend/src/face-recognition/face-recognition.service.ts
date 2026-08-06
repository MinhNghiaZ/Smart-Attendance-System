import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { RedisService } from '../redis/redis.service';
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
 * This matches the seeded value in backend/prisma/seed.ts.
 */
const DEFAULT_MIN_CONFIDENCE = 0.85;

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
   * Uses the B-Tree primary key index on student_id for O(1) row lookup.
   * Distance is calculated in-memory on the single matched row.
   *
   * @param studentId         UUID of the student to verify.
   * @param queryEmbedding    512-dimensional ArcFace vector from the AI service.
   * @param overrideThreshold Optional threshold override (bypasses DB / cache).
   */
  async verifyStudentFace(
    studentId: string,
    queryEmbedding: number[],
    overrideThreshold?: number,
  ): Promise<FaceMatchResultDto> {
    const vectorStr = formatVectorForPg(queryEmbedding);
    const minConfidence = await this.resolveMinConfidence(overrideThreshold);

    this.logger.debug(
      `Verifying face for student ${studentId} (minConfidence=${minConfidence})`,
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
      this.logger.warn(`Student ${studentId} has no registered face embedding`);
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

    this.logger.debug(
      `Face verification result: distance=${distance.toFixed(4)}, ` +
        `similarity=${similarity.toFixed(4)}, isMatch=${isMatch}`,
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
   * Uses $executeRaw because face_embedding is an Unsupported("vector(512)")
   * column — Prisma Client's update() would silently omit it.
   *
   * @param studentId  UUID of the student.
   * @param embedding  512-dimensional ArcFace vector from the AI service.
   * @throws {Error}   If the studentId does not exist in student_profile.
   */
  async registerStudentFace(
    studentId: string,
    embedding: number[],
  ): Promise<void> {
    const vectorStr = formatVectorForPg(embedding);

    this.logger.log(`Registering face embedding for student ${studentId}`);

    const affectedRows: number = await this.prisma.$executeRaw`
      UPDATE student_profile
      SET face_embedding = ${vectorStr}::vector
      WHERE student_id = ${studentId}::uuid
    `;

    if (affectedRows === 0) {
      throw new Error(
        `student_profile row not found for student_id=${studentId}`,
      );
    }

    this.logger.log(`Face embedding registered for student ${studentId}`);
  }
}
