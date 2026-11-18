import { describe, expect, it } from 'vitest';
import { isFacingCamera } from '../faceOrientation';

describe('frontal face gate', () => {
  const front = [{ x: 100, y: 100 }, { x: 200, y: 100 }, { x: 150, y: 150 }, { x: 150, y: 190 }];
  it('accepts frontal faces regardless of size or horizontal mirroring', () => {
    expect(isFacingCamera(front)).toBe(true);
    expect(isFacingCamera(front.map(p => ({ x: 600 - p.x * 2, y: p.y * 2 })))).toBe(true);
  });
  it('accepts a slight turn', () => {
    expect(isFacingCamera(front.map((p, i) => i === 2 ? { ...p, x: 182 } : p))).toBe(true);
  });
  it.each([115, 185])('rejects a centered bounding box with nose turned to %s', x => {
    expect(isFacingCamera(front.map((p, i) => i === 2 ? { ...p, x } : p))).toBe(false);
  });
  it.each([105, 185])('rejects looking up/down', y => {
    expect(isFacingCamera(front.map((p, i) => i === 2 ? { ...p, y } : p))).toBe(false);
  });
  it('fails closed on missing, invalid or collapsed landmarks', () => {
    expect(isFacingCamera([])).toBe(false);
    expect(isFacingCamera(front.map(p => ({ ...p, x: NaN })))).toBe(false);
    expect(isFacingCamera(front.map(() => ({ x: 1, y: 1 })))).toBe(false);
  });
  it('rejects sideways head tilt', () => {
    expect(isFacingCamera(front.map((p, i) => i === 1 ? { ...p, y: 140 } : p))).toBe(false);
  });
});
