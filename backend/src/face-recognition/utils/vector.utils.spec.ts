import { formatVectorForPg, parsePgVector } from './vector.utils';

describe('vector.utils (pgvector serialization & parsing)', () => {
  it('formatVectorForPg should serialize a valid 512-dim float array', () => {
    const vec = Array.from({ length: 512 }, (_, i) => i * 0.001);
    const formatted = formatVectorForPg(vec);
    expect(formatted.startsWith('[0,0.001,')).toBe(true);
    expect(formatted.endsWith(']')).toBe(true);

    const parsed = parsePgVector(formatted);
    expect(parsed).toHaveLength(512);
    expect(parsed[1]).toBeCloseTo(0.001);
  });

  it('formatVectorForPg should throw on invalid dimensions or NaN/Infinity', () => {
    expect(() => formatVectorForPg([1, 2, 3])).toThrow(
      /Invalid embedding dimension/,
    );

    const withNaN = Array(512).fill(0.1);
    withNaN[10] = Number.NaN;
    expect(() => formatVectorForPg(withNaN)).toThrow(
      /Invalid embedding value at index 10/,
    );

    const withInf = Array(512).fill(0.1);
    withInf[500] = Number.POSITIVE_INFINITY;
    expect(() => formatVectorForPg(withInf)).toThrow(
      /Invalid embedding value at index 500/,
    );
  });

  it('parsePgVector should throw on wrong dimensions or non-numeric elements', () => {
    expect(() => parsePgVector('[0.1,0.2]')).toThrow(
      /Invalid pgvector string dimension/,
    );

    const badParts = Array(512).fill('0.1');
    badParts[42] = 'not-a-number';
    expect(() => parsePgVector(`[${badParts.join(',')}]`)).toThrow(
      /Invalid value at index 42/,
    );
  });
});
