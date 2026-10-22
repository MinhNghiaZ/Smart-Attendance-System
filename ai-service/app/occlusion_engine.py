"""
Occlusion Detection Engine — Eye Occlusion and Sunglasses Detection.

Analyzes facial keypoints and spectral luminance to detect sunglasses, tinted glasses,
or heavy dark occlusions covering the eyes.
Zero external heavy dependencies — pure OpenCV & NumPy matrix operations (<1ms latency).
"""

import cv2
import numpy as np


def predict_sunglasses(
    img: np.ndarray,
    bbox: list[int] | tuple[int, int, int, int],
    kps: list[list[int]] | np.ndarray | None = None,
) -> dict:
    """
    Detect whether a detected face is wearing dark sunglasses or has heavily occluded eyes.

    Args:
        img: Full-frame BGR image (OpenCV format, HxWxC uint8).
        bbox: [x1, y1, x2, y2] bounding box coordinates.
        kps: Optional 5 facial landmarks [[x_le, y_le], [x_re, y_re], [x_nose, y_nose], ...].

    Returns:
        {
            "is_sunglasses": bool,        # True if sunglasses/dark eye occlusion detected
            "sunglasses_score": float,   # Probability / severity score [0.0, 1.0]
            "dark_pixel_ratio": float,   # Proportion of dark pixels in eye band
            "luminance_ratio": float,    # Eye brightness vs forehead skin brightness
        }
    """
    if img is None or img.size == 0:
        return {
            "is_sunglasses": False,
            "sunglasses_score": 0.0,
            "dark_pixel_ratio": 0.0,
            "luminance_ratio": 1.0,
        }

    img_h, img_w = img.shape[:2]
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY) if len(img.shape) == 3 else img

    # Clamp bbox within image boundaries
    x1 = max(0, int(bbox[0]))
    y1 = max(0, int(bbox[1]))
    x2 = min(img_w - 1, int(bbox[2]))
    y2 = min(img_h - 1, int(bbox[3]))

    w = max(x2 - x1, 1)
    h = max(y2 - y1, 1)

    # 1. Determine Forehead (reference skin) and Eye Regions (ROI)
    # Check if landmarks (kps) are provided
    has_kps = False
    if kps is not None and len(kps) >= 2:
        try:
            le_x, le_y = int(kps[0][0]), int(kps[0][1])
            re_x, re_y = int(kps[1][0]), int(kps[1][1])
            eye_dist = np.hypot(re_x - le_x, re_y - le_y)
            if eye_dist > 10:
                has_kps = True
                eye_r = int(eye_dist * 0.22)
                le_crop = gray[max(0, le_y - eye_r) : min(img_h, le_y + eye_r), max(0, le_x - eye_r) : min(img_w, le_x + eye_r)]
                re_crop = gray[max(0, re_y - eye_r) : min(img_h, re_y + eye_r), max(0, re_x - eye_r) : min(img_w, re_x + eye_r)]
                
                mid_x = (le_x + re_x) // 2
                forehead_y = max(0, min(le_y, re_y) - int(eye_dist * 0.35))
                forehead_r = int(eye_dist * 0.20)
                forehead_crop = gray[
                    max(0, forehead_y - forehead_r) : min(img_h, forehead_y + forehead_r),
                    max(0, mid_x - forehead_r) : min(img_w, mid_x + forehead_r),
                ]
        except Exception:
            has_kps = False

    # Fallback to proportional bounding box if kps unavailable
    if not has_kps:
        forehead_crop = gray[
            y1 + int(0.18 * h) : y1 + int(0.32 * h),
            x1 + int(0.30 * w) : x1 + int(0.70 * w),
        ]
        le_crop = gray[
            y1 + int(0.36 * h) : y1 + int(0.54 * h),
            x1 + int(0.18 * w) : x1 + int(0.46 * w),
        ]
        re_crop = gray[
            y1 + int(0.36 * h) : y1 + int(0.54 * h),
            x1 + int(0.54 * w) : x1 + int(0.82 * w),
        ]

    # 2. Extract metrics
    f_mean = float(np.mean(forehead_crop)) if forehead_crop.size > 0 else 128.0
    eye_pixels = np.concatenate([le_crop.flatten(), re_crop.flatten()]) if (le_crop.size > 0 and re_crop.size > 0) else np.array([128.0])
    eye_mean = float(np.mean(eye_pixels))

    # Dark pixel ratio (intensity < 55)
    dark_ratio = float(np.mean(eye_pixels < 55))
    lum_ratio = eye_mean / max(f_mean, 1.0)

    # 3. Decision Boundary
    # Normal eyes: dark_ratio < 0.15 (pupil only), lum_ratio ~ 0.9 - 1.1 (skin + sclera)
    # Dark Sunglasses: dark_ratio >= 0.25 (large dark lenses), lum_ratio < 0.92
    sunglasses_score = min(1.0, max(0.0, dark_ratio * 2.2 + max(0.0, 0.85 - lum_ratio)))
    is_sunglasses = bool(dark_ratio >= 0.25 and lum_ratio < 0.92)

    return {
        "is_sunglasses": is_sunglasses,
        "sunglasses_score": round(sunglasses_score, 4),
        "dark_pixel_ratio": round(dark_ratio, 4),
        "luminance_ratio": round(lum_ratio, 4),
    }
