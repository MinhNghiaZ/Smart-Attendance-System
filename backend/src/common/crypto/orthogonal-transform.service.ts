import {
  Injectable,
  Logger,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

/**
 * OrthogonalTransformService
 *
 * Generates and manages a secret 512×512 orthogonal matrix M that is used to
 * transform raw ArcFace embeddings before they are stored in or compared
 * against the PostgreSQL pgvector column.
 *
 * Security property
 * ─────────────────
 * Because M is orthogonal (MᵀM = I₅₁₂), cosine distance is preserved exactly:
 *
 *   cos_dist(Mu, Mv) = cos_dist(u, v)
 *
 * This means pgvector matching accuracy is unchanged, but stored embeddings
 * are unusable to an attacker who obtains the database without the matrix.
 *
 * Matrix persistence (drift protection)
 * ──────────────────────────────────────
 * The matrix is generated once and written to `matrix_v1.bin` as a raw
 * Float64Array buffer.  On subsequent boots the file is read back directly,
 * eliminating any risk of floating-point or library-version drift between
 * Node.js or BLAS upgrades producing a slightly different M and invalidating
 * previously stored embeddings.
 *
 * File format: 512 × 512 × 8 bytes = 2,097,152 bytes (row-major, Float64).
 */
@Injectable()
export class OrthogonalTransformService implements OnModuleInit {
  private readonly logger = new Logger(OrthogonalTransformService.name);

  /** Flat row-major representation of the 512×512 orthogonal matrix M. */
  private matrix!: Float64Array;

  private readonly dim = 512;
  private readonly matrixFilename = 'matrix_v1.bin';
  private readonly storagePath: string;
  private readonly transformSecret: string;

  constructor(private readonly configService: ConfigService) {
    this.storagePath = this.configService.get<string>(
      'biometrics.storagePath',
      'storage/biometrics',
    );
    this.transformSecret = this.configService.get<string>(
      'biometrics.transformSecret',
      '',
    );
  }

  onModuleInit(): void {
    const matrixPath = path.join(this.storagePath, this.matrixFilename);
    this.ensureStorageDirectory();

    if (fs.existsSync(matrixPath)) {
      this.matrix = this.loadMatrix(matrixPath);
      this.logger.log(`Loaded orthogonal matrix from ${matrixPath}`);
    } else {
      this.logger.log(
        'No persisted matrix found — generating from EMBEDDING_TRANSFORM_SECRET…',
      );
      this.matrix = this.generateMatrix();
      this.saveMatrix(matrixPath, this.matrix);
      this.logger.log(`Orthogonal matrix generated and saved to ${matrixPath}`);
    }
  }

  // ── Public API ──────────────────────────────────────────────────────────────

  /**
   * Apply the orthogonal transformation: e' = M × e.
   *
   * @param rawEmbedding  512-dimensional ArcFace vector (raw, un-transformed).
   * @returns             512-dimensional transformed vector suitable for pgvector storage.
   * @throws {Error}      If the input does not have exactly 512 dimensions.
   */
  transform(rawEmbedding: number[]): number[] {
    if (rawEmbedding.length !== this.dim) {
      throw new Error(
        `OrthogonalTransformService: expected ${this.dim}-dimensional embedding, got ${rawEmbedding.length}`,
      );
    }

    const result = new Float64Array(this.dim);
    for (let row = 0; row < this.dim; row++) {
      let sum = 0;
      const offset = row * this.dim;
      for (let col = 0; col < this.dim; col++) {
        sum += this.matrix[offset + col] * rawEmbedding[col];
      }
      result[row] = sum;
    }

    return Array.from(result);
  }

  // ── Private: matrix generation ──────────────────────────────────────────────

  /**
   * Generate a deterministic 512×512 orthogonal matrix from the secret
   * passphrase using HMAC-SHA256 as a DRBG seeded stream, followed by
   * Gram-Schmidt orthogonalisation.
   *
   * The function is deterministic given the same secret, but the passphrase
   * alone is not sufficient to regenerate the matrix without the algorithm
   * implementation — the persisted binary file is the operational source of
   * truth after first boot.
   */
  private generateMatrix(): Float64Array {
    // Step 1 — fill a dim×dim matrix with pseudo-random values derived from
    // the secret passphrase using counter-mode HMAC-SHA256.
    const A = this.generatePseudoRandomMatrix();

    // Step 2 — Gram-Schmidt orthogonalisation to produce orthonormal columns.
    return this.gramSchmidt(A);
  }

  /**
   * Generate a `dim × dim` pseudo-random matrix using counter-mode HMAC-SHA256
   * keyed by the transform secret.  Each row is produced by hashing the secret
   * with a counter so the output is deterministic but cryptographically
   * unpredictable without the key.
   */
  private generatePseudoRandomMatrix(): Float64Array {
    const totalFloats = this.dim * this.dim;
    const A = new Float64Array(totalFloats);
    let floatIdx = 0;

    for (let counter = 0; floatIdx < totalFloats; counter++) {
      const hmac = crypto.createHmac('sha256', this.transformSecret);
      hmac.update(`orthogonal_matrix_v1:${counter}`);
      const digest = hmac.digest(); // 32 bytes

      // Extract 4 uniform floats in (-1, 1) from each 32-byte digest.
      // Treat each 8-byte chunk as a BigUint64 and map to (-1, 1) to avoid
      // NaN/Infinity that can appear when interpreting raw bytes as IEEE 754
      // doubles via readDoubleLE.
      const MAX_U64 = BigInt('18446744073709551616'); // 2^64
      for (let b = 0; b < 32 && floatIdx < totalFloats; b += 8, floatIdx++) {
        const u64 = digest.readBigUInt64LE(b);
        // Map [0, 2^64) → (-1, 1)
        A[floatIdx] = (Number(u64) / Number(MAX_U64)) * 2 - 1;
      }
    }

    return A;
  }

  /**
   * Gram-Schmidt orthogonalisation in column-major order.
   *
   * Treats the input as a matrix whose COLUMNS are the vectors to orthogonalise.
   * Returns the orthonormal basis stored in row-major order (to match how
   * `transform` indexes into the matrix).
   *
   * Time complexity: O(dim³).  For dim=512 this is ~134M operations — fast
   * enough for a one-time startup cost.
   */
  private gramSchmidt(A: Float64Array): Float64Array {
    const dim = this.dim;
    // We work in column-major order for the Gram-Schmidt pass.
    // columns[j] is the j-th orthonormal basis vector.
    const columns: Float64Array[] = [];

    for (let j = 0; j < dim; j++) {
      // Extract column j from row-major A
      const col = new Float64Array(dim);
      for (let i = 0; i < dim; i++) {
        col[i] = A[i * dim + j];
      }

      // Subtract projections onto all previously computed orthogonal vectors
      for (const prev of columns) {
        const dot = this.dot(col, prev);
        for (let i = 0; i < dim; i++) {
          col[i] -= dot * prev[i];
        }
      }

      // Normalise
      const norm = Math.sqrt(this.dot(col, col));
      if (norm < 1e-10) {
        // Degenerate column — replace with a canonical basis vector not yet used
        this.logger.warn(
          `Gram-Schmidt: degenerate column ${j} (norm=${norm.toPrecision(6)}); using fallback basis vector`,
        );
        col.fill(0);
        col[j] = 1;
      } else {
        for (let i = 0; i < dim; i++) {
          col[i] /= norm;
        }
      }

      columns.push(col);
    }

    // Pack columns back into row-major output matrix M
    const M = new Float64Array(dim * dim);
    for (let j = 0; j < dim; j++) {
      for (let i = 0; i < dim; i++) {
        M[i * dim + j] = columns[j][i];
      }
    }

    return M;
  }

  /** Dot product of two equal-length Float64Arrays. */
  private dot(a: Float64Array, b: Float64Array): number {
    let sum = 0;
    for (let i = 0; i < a.length; i++) {
      sum += a[i] * b[i];
    }
    return sum;
  }

  // ── Private: filesystem helpers ─────────────────────────────────────────────

  private ensureStorageDirectory(): void {
    if (!fs.existsSync(this.storagePath)) {
      fs.mkdirSync(this.storagePath, { recursive: true, mode: 0o700 });
    }
  }

  /**
   * Write the matrix as a raw Float64Array buffer to a file atomically.
   * Uses a .tmp file and rename to avoid partially written files.
   */
  private saveMatrix(targetPath: string, matrix: Float64Array): void {
    const tmpPath = targetPath + '.tmp';
    const buffer = Buffer.from(matrix.buffer);
    fs.writeFileSync(tmpPath, buffer);
    fs.renameSync(tmpPath, targetPath);
    // Note: read-only chmod is intentionally skipped to keep the file writable
    // for testing and to avoid EPERM on Windows. Production hardening should
    // be achieved via filesystem ACLs or a dedicated secret volume.
  }

  /**
   * Load a matrix from a raw Float64Array buffer file.
   * Validates the file size matches exactly dim × dim × 8 bytes.
   */
  private loadMatrix(filePath: string): Float64Array {
    const expectedBytes = this.dim * this.dim * 8;
    const raw = fs.readFileSync(filePath);

    if (raw.length !== expectedBytes) {
      throw new Error(
        `OrthogonalTransformService: matrix file size mismatch. ` +
          `Expected ${expectedBytes} bytes, got ${raw.length}. ` +
          `Delete ${filePath} to regenerate.`,
      );
    }

    // Safely construct Float64Array from Node.js Buffer, respecting byteOffset.
    const ab = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length);
    return new Float64Array(ab);
  }
}
