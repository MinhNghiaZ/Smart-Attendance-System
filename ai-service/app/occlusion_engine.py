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

    # 1. Determine Reference Skin (Forehead + Upper Cheek) and Tight Eye Aperture ROI
    # Using a tighter vertical radius (ry_up=0.12, ry_down=0.14) avoids capturing
    # thick eyebrows or the top rim of normal prescription glasses.
    has_kps = False
    skin_samples = []
    if kps is not None and len(kps) >= 2:
        try:
            le_x, le_y = int(kps[0][0]), int(kps[0][1])
            re_x, re_y = int(kps[1][0]), int(kps[1][1])
            eye_dist = np.hypot(re_x - le_x, re_y - le_y)
            if eye_dist > 10:
                has_kps = True
                rx = max(4, int(eye_dist * 0.20))
                ry_up = max(3, int(eye_dist * 0.12))
                ry_down = max(3, int(eye_dist * 0.14))
                le_crop = gray[
                    max(0, le_y - ry_up) : min(img_h, le_y + ry_down),
                    max(0, le_x - rx) : min(img_w, le_x + rx),
                ]
                re_crop = gray[
                    max(0, re_y - ry_up) : min(img_h, re_y + ry_down),
                    max(0, re_x - rx) : min(img_w, re_x + rx),
                ]

                mid_x = (le_x + re_x) // 2
                forehead_y = max(0, min(le_y, re_y) - int(eye_dist * 0.32))
                forehead_r = max(4, int(eye_dist * 0.18))
                forehead_crop = gray[
                    max(0, forehead_y - forehead_r) : min(img_h, forehead_y + forehead_r),
                    max(0, mid_x - forehead_r) : min(img_w, mid_x + forehead_r),
                ]
                if forehead_crop.size > 0:
                    skin_samples.append(float(np.percentile(forehead_crop, 60)))

                cheek_y = min(img_h - 1, max(le_y, re_y) + int(eye_dist * 0.28))
                cheek_r = max(4, int(eye_dist * 0.14))
                l_cheek = gray[
                    max(0, cheek_y - cheek_r) : min(img_h, cheek_y + cheek_r),
                    max(0, le_x - cheek_r) : min(img_w, le_x + cheek_r),
                ]
                r_cheek = gray[
                    max(0, cheek_y - cheek_r) : min(img_h, cheek_y + cheek_r),
                    max(0, re_x - cheek_r) : min(img_w, re_x + cheek_r),
                ]
                if l_cheek.size > 0:
                    skin_samples.append(float(np.mean(l_cheek)))
                if r_cheek.size > 0:
                    skin_samples.append(float(np.mean(r_cheek)))
        except Exception:
            has_kps = False

    # Fallback to proportional bounding box if kps unavailable
    if not has_kps:
        forehead_crop = gray[
            y1 + int(0.18 * h) : y1 + int(0.32 * h),
            x1 + int(0.30 * w) : x1 + int(0.70 * w),
        ]
        if forehead_crop.size > 0:
            skin_samples.append(float(np.mean(forehead_crop)))
        le_crop = gray[
            y1 + int(0.38 * h) : y1 + int(0.50 * h),
            x1 + int(0.18 * w) : x1 + int(0.46 * w),
        ]
        re_crop = gray[
            y1 + int(0.38 * h) : y1 + int(0.50 * h),
            x1 + int(0.54 * w) : x1 + int(0.82 * w),
        ]

    # 2. Extract metrics
    f_mean = float(np.median(skin_samples)) if skin_samples else 128.0
    eye_pixels = (
        np.concatenate([le_crop.flatten(), re_crop.flatten()])
        if (le_crop.size > 0 and re_crop.size > 0)
        else np.array([128.0])
    )
    eye_mean = float(np.mean(eye_pixels))
    eye_p80 = float(np.percentile(eye_pixels, 80))

    # Dark pixel ratio (intensity < 55)
    dark_ratio = float(np.mean(eye_pixels < 55))
    lum_ratio = eye_mean / max(f_mean, 1.0)
    bright_aperture_ratio = eye_p80 / max(f_mean, 1.0)

    # 3. Decision Boundary
    # Clear prescription glasses: sclera & eyelid skin inside the lens remain bright
    # (bright_aperture_ratio >= 0.78), even if dark frame rims touch the edge.
    # Dark Sunglasses: tinted lens darkens the entire aperture (dark_ratio >= 0.28,
    # lum_ratio < 0.85, bright_aperture_ratio < 0.78).
    is_sunglasses = bool(
        dark_ratio >= 0.28 and lum_ratio < 0.85 and bright_aperture_ratio < 0.78
    )
    if is_sunglasses:
        sunglasses_score = min(
            1.0, max(0.68, dark_ratio * 2.0 + max(0.0, 0.85 - lum_ratio))
        )
    else:
        sunglasses_score = min(0.35, dark_ratio * 1.2)

    return {
        "is_sunglasses": is_sunglasses,
        "sunglasses_score": round(sunglasses_score, 4),
        "dark_pixel_ratio": round(dark_ratio, 4),
        "luminance_ratio": round(lum_ratio, 4),
    }
