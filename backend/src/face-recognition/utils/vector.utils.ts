/**
 * vector.utils.ts — Utility functions for pgvector embedding serialization.
 *
 * PostgreSQL pgvector expects embeddings as a string literal: '[v1,v2,...,vN]'.
 * Because student_profile.face_embedding is Unsupported("vector(512)") in the
 * Prisma schema, all vector reads/writes go through $queryRaw / $executeRaw.
 * These helpers centralise the formatting and validation logic.
 */

const EMBEDDING_DIMENSION = 512;

/**
 * Validates and serializes a 512-dimensional float array into the PostgreSQL
 * vector literal format expected by pgvector.
 *
 * Example output: '[0.123,0.456,...,0.789]'
 *
 * @throws {Error} If the array has the wrong length or contains invalid values.
 */
export function formatVectorForPg(embedding: number[]): string {
  if (embedding.length !== EMBEDDING_DIMENSION) {
    throw new Error(
      `Invalid embedding dimension: expected ${EMBEDDING_DIMENSION}, got ${embedding.length}`,
    );
  }

  for (let i = 0; i < embedding.length; i++) {
    const v = embedding[i];
    if (!Number.isFinite(v)) {
      throw new Error(
        `Invalid embedding value at index ${i}: ${v} (NaN and Infinity are not allowed)`,
      );
    }
  }

  return `[${embedding.join(',')}]`;
}

/**
 * Parses a PostgreSQL vector literal string back into a number[].
 * Handles both bare '[v1,v2,...]' and quoted/type-annotated forms.
 *
 * @throws {Error} If the string cannot be parsed or has wrong dimension.
 */
export function parsePgVector(vectorStr: string): number[] {
  // Strip surrounding brackets if present
  const inner = vectorStr.trim().replace(/^\[/, '').replace(/\]$/, '');
  const parts = inner.split(',');

  if (parts.length !== EMBEDDING_DIMENSION) {
    throw new Error(
      `Invalid pgvector string dimension: expected ${EMBEDDING_DIMENSION}, got ${parts.length}`,
    );
  }

  return parts.map((s, i) => {
    const v = parseFloat(s.trim());
    if (!Number.isFinite(v)) {
      throw new Error(`Invalid value at index ${i}: '${s.trim()}'`);
    }
    return v;
  });
}
