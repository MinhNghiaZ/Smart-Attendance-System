"""Frontal image quality gate using SCRFD's five pixel-space landmarks.

2D proportions are a heuristic, not calibrated head angles or liveness.
Thresholds match frontend/src/lib/utils/faceOrientation.ts.
"""
import math


def is_facing_camera(kps) -> bool:
    if kps is None or len(kps) != 5:
        return False
    try:
        if any(len(p) != 2 or not all(math.isfinite(v) for v in p) for p in kps):
            return False
        left, right = sorted(kps[:2], key=lambda p: p[0])
        nose = kps[2]
        mouth = [(kps[3][i] + kps[4][i]) / 2 for i in range(2)]
        dx, dy = right[0] - left[0], right[1] - left[1]
        span = math.hypot(dx, dy)
        if span < 1 or abs(dy) / span > 0.36:
            return False
        cx, cy = (left[0] + right[0]) / 2, (left[1] + right[1]) / 2

        def horizontal(p):
            return ((p[0] - cx) * dx + (p[1] - cy) * dy) / span**2

        def vertical(p):
            return (-(p[0] - cx) * dy + (p[1] - cy) * dx) / span**2

        height = vertical(mouth)
        return (abs(horizontal(nose)) <= 0.34 and abs(horizontal(mouth)) <= 0.34
                and 0.45 <= height <= 1.5 and 0.18 <= vertical(nose) / height <= 0.90)
    except (TypeError, ValueError, IndexError):
        return False
