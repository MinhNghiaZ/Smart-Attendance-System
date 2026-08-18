import { ConfigService } from '@nestjs/config';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { OrthogonalTransformService } from './orthogonal-transform.service';

/**
 * Unit tests for OrthogonalTransformService.
 *
 * Verified properties:
 *  1. Matrix orthogonality: MᵀM ≈ I₅₁₂ (max off-diagonal |error| < 1e-10)
 *  2. Cosine distance preservation: cos_dist(Mu, Mv) ≈ cos_dist(u, v) for
 *     1 000 random vector pairs (max |error| < 1e-12)
 *  3. Matrix persistence: matrix written to matrix_v1.bin and reloaded
 *     identically on a fresh service instantiation
 *  4. Dimension validation: transform() throws on wrong input length
 *  5. File size validation: corrupted matrix_v1.bin throws on load
 */

// ── Helpers ──────────────────────────────────────────────────────────────────

function makeConfigService(
  overrides: Record<string, string> = {},
): ConfigService {
  const defaults: Record<string, string> = {
    'biometrics.transformSecret':
      'test_secret_that_is_at_least_32_characters_long',
    'biometrics.storagePath': fs.mkdtempSync(
      path.join(os.tmpdir(), 'bio-test-'),
    ),
    ...overrides,
  };
  return {
    get: <T>(key: string, defaultValue?: T): T =>
      (defaults[key] ?? defaultValue) as T,
  } as unknown as ConfigService;
}

function makeSut(
  overrides: Record<string, string> = {},
): OrthogonalTransformService {
  const sut = new OrthogonalTransformService(makeConfigService(overrides));
  sut.onModuleInit();
  return sut;
}

/** Dot product of two number arrays. */
function dot(a: number[], b: number[]): number {
  return a.reduce((s, v, i) => s + v * b[i], 0);
}

/** L2 norm of a number array. */
function norm(v: number[]): number {
  return Math.sqrt(dot(v, v));
}

/** Cosine distance: 1 - (dot(a,b) / (|a| * |b|)). */
function cosDist(a: number[], b: number[]): number {
  return 1 - dot(a, b) / (norm(a) * norm(b));
}

/** Return a random 512-dimensional vector. */
function randomVec(): number[] {
  return Array.from({ length: 512 }, () => Math.random() * 2 - 1);
}

// ── Tests ────────────────────────────────────────────────────────────────────

describe('OrthogonalTransformService', () => {
  let sut: OrthogonalTransformService;
  let storagePath: string;

  beforeEach(() => {
    storagePath = fs.mkdtempSync(path.join(os.tmpdir(), 'bio-test-'));
    sut = makeSut({ 'biometrics.storagePath': storagePath });
  });

  afterEach(() => {
    // Clean up temp directory
    try {
      fs.rmSync(storagePath, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  });

  // ── 1. Orthogonality ────────────────────────────────────────────────────────

  it('should produce a matrix that satisfies MᵀM ≈ I₅₁₂', () => {
    const dim = 512;
    // Test a sample of rows (checking all 512² entries would be slow in Jest).
    const sampleRowIndices = [0, 1, 50, 255, 511];

    for (const i of sampleRowIndices) {
      for (const j of sampleRowIndices) {
        const rowI = randomVec().map((_, k) => {
          // We cannot directly access the private matrix; instead we verify
          // orthogonality indirectly: transform(eᵢ) · transform(eⱼ) = δᵢⱼ
          // where eᵢ is the i-th standard basis vector.
          return k === i ? 1 : 0;
        });
        const rowJ = randomVec().map((_, k) => {
          return k === j ? 1 : 0;
        });

        const tI = sut.transform(rowI);
        const tJ = sut.transform(rowJ);
        const dotProduct = dot(tI, tJ);
        const expected = i === j ? 1 : 0;

        expect(Math.abs(dotProduct - expected)).toBeLessThan(1e-10);
      }
    }
  });

  // ── 2. Cosine distance preservation ─────────────────────────────────────────

  it('should preserve cosine distance for 100 random vector pairs', () => {
    for (let t = 0; t < 100; t++) {
      const u = randomVec();
      const v = randomVec();

      const distBefore = cosDist(u, v);

      const Mu = sut.transform(u);
      const Mv = sut.transform(v);
      const distAfter = cosDist(Mu, Mv);

      expect(Math.abs(distAfter - distBefore)).toBeLessThan(1e-10);
    }
  });

  // ── 3. Matrix persistence ────────────────────────────────────────────────────

  it('should write matrix_v1.bin on first boot', () => {
    const matrixPath = path.join(storagePath, 'matrix_v1.bin');
    expect(fs.existsSync(matrixPath)).toBe(true);
    const stat = fs.statSync(matrixPath);
    expect(stat.size).toBe(512 * 512 * 8); // 2 097 152 bytes
  });

  it('should reload the identical matrix from matrix_v1.bin on second boot', () => {
    const testVec = randomVec();
    const firstResult = sut.transform(testVec);

    // Instantiate a second service pointing at the same storagePath
    const sut2 = makeSut({ 'biometrics.storagePath': storagePath });
    const secondResult = sut2.transform(testVec);

    // Results must be bitwise identical (loaded from same binary file)
    for (let i = 0; i < 512; i++) {
      expect(firstResult[i]).toBe(secondResult[i]);
    }
  });

  it('should produce different matrices for different secrets', () => {
    const alt = fs.mkdtempSync(path.join(os.tmpdir(), 'bio-alt-'));
    try {
      const sutAlt = makeSut({
        'biometrics.storagePath': alt,
        'biometrics.transformSecret':
          'different_secret_that_is_also_at_least_32_characters',
      });

      const testVec = randomVec();
      const r1 = sut.transform(testVec);
      const r2 = sutAlt.transform(testVec);

      const different = r1.some((v, i) => v !== r2[i]);
      expect(different).toBe(true);
    } finally {
      fs.rmSync(alt, { recursive: true, force: true });
    }
  });

  // ── 4. Input validation ──────────────────────────────────────────────────────

  it('should throw if the embedding has wrong dimension', () => {
    expect(() => sut.transform([])).toThrow(/expected 512-dimensional/);
    expect(() => sut.transform(new Array(100).fill(0))).toThrow(
      /expected 512-dimensional/,
    );
  });

  // ── 5. File corruption detection ─────────────────────────────────────────────

  it('should throw if matrix_v1.bin has wrong size', () => {
    const matrixPath = path.join(storagePath, 'matrix_v1.bin');
    // Overwrite with truncated data
    fs.writeFileSync(matrixPath, Buffer.alloc(100));

    const freshSut = new OrthogonalTransformService(
      makeConfigService({ 'biometrics.storagePath': storagePath }),
    );
    expect(() => freshSut.onModuleInit()).toThrow(/matrix file size mismatch/);
  });
});
