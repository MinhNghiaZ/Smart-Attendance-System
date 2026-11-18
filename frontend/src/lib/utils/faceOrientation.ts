type Point = { x: number; y: number };

/** Pixel-space eyes, nose, mouth center. A conservative 2D frontal-quality
 * heuristic, not a calibrated yaw/pitch measurement or a liveness test.
 * Keep thresholds aligned with ai-service/app/face_orientation.py.
 */
export function isFacingCamera(points: readonly Point[]): boolean {
  if (points.length < 4 || points.slice(0, 4).some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y))) return false;
  const [eyeA, eyeB, nose, mouth] = points;
  const left = eyeA.x < eyeB.x ? eyeA : eyeB;
  const right = eyeA.x < eyeB.x ? eyeB : eyeA;
  const dx = right.x - left.x;
  const dy = right.y - left.y;
  const span = Math.hypot(dx, dy);
  if (span < 1 || Math.abs(dy) / span > 0.36) return false;
  const cx = (left.x + right.x) / 2;
  const cy = (left.y + right.y) / 2;
  const horizontal = (p: Point) => ((p.x - cx) * dx + (p.y - cy) * dy) / (span * span);
  const vertical = (p: Point) => (-(p.x - cx) * dy + (p.y - cy) * dx) / (span * span);
  const mouthHeight = vertical(mouth);
  const noseRatio = vertical(nose) / mouthHeight;
  return Math.abs(horizontal(nose)) <= 0.34 && Math.abs(horizontal(mouth)) <= 0.34
    && mouthHeight >= 0.45 && mouthHeight <= 1.5 && noseRatio >= 0.18 && noseRatio <= 0.90;
}
