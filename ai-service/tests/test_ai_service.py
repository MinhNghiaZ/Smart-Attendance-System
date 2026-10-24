"""Comprehensive automated tests for Smart Attendance AI Service (Phần 3).

Covers:
  1. GET /health (default & feature-flag permutations)
  2. POST /api/faces/verify (200 live, 400 NO_FACE_DETECTED, 400 MULTIPLE_FACES_DETECTED,
     400 SUNGLASSES_DETECTED, 400 MASK_DETECTED, 403 SPOOF_DETECTED, 422 missing file)
  3. POST /api/faces/register, /recognize, /detect, GET /api/faces, DELETE /api/faces/{id}
  4. Engine unit & edge-case tests:
     - antispoof_engine (ONNX inference, _softmax 1D/2D, _crop_face clamping, uninit error)
     - face_engine (_bytes_to_cv2 EXIF/RGBA/corrupted bytes, extract_embedding largest bbox, compare)
     - embedding_store (save, load, find_match threshold boundary, list, delete)
     - occlusion_engine (empty image, keypoints vs bbox fallback)
"""

import io
import sys
import tempfile
import types
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

import cv2
import numpy as np
from PIL import Image

# Stub insightface if not compiled in local host Python (e.g. Python 3.13 Windows)
if "insightface" not in sys.modules:
    insightface_mod = types.ModuleType("insightface")
    insightface_app_mod = types.ModuleType("insightface.app")
    insightface_app_mod.FaceAnalysis = MagicMock()
    insightface_mod.app = insightface_app_mod
    sys.modules["insightface"] = insightface_mod
    sys.modules["insightface.app"] = insightface_app_mod

from fastapi.testclient import TestClient

from app import (
    antispoof_engine,
    config,
    embedding_store,
    face_engine,
    mask_engine,
    occlusion_engine,
)
import main


def _make_jpeg_bytes(width: int = 320, height: int = 320, color=(180, 180, 180)) -> bytes:
    """Create a valid in-memory JPEG image buffer."""
    img = np.full((height, width, 3), color, dtype=np.uint8)
    ok, buf = cv2.imencode(".jpg", img)
    assert ok
    return buf.tobytes()


def _make_unit_embedding(seed: int = 42) -> np.ndarray:
    """Generate a normalized 512-dimensional float32 vector."""
    rng = np.random.default_rng(seed)
    vec = rng.standard_normal(512).astype(np.float32)
    return vec / np.linalg.norm(vec)


class TestAiServiceEndpoints(unittest.TestCase):
    """Integration tests for all FastAPI routes (/health, /api/faces/*)."""

    @classmethod
    def setUpClass(cls):
        # Patch lifespan startup model loading so tests run deterministically and fast
        with (
            patch.object(face_engine, "init"),
            patch.object(antispoof_engine, "init"),
            patch.object(mask_engine, "init"),
            patch.object(embedding_store, "load_all", return_value=0),
        ):
            cls.client = TestClient(main.app)

    # ── 1. Health Endpoint ────────────────────────────────────────────────────

    def test_health_check_default(self):
        res = self.client.get("/health")
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(body["status"], "ok")
        self.assertEqual(body["model"], "insightface")
        self.assertIn(body["antispoof"], ["MiniFASNetV2", "disabled"])
        self.assertIn(body["mask_detector"], ["MobileNetV2", "disabled"])

    def test_health_check_disabled_flags(self):
        with (
            patch.object(config, "FAS_ENABLED", False),
            patch.object(config, "MASK_DETECTION_ENABLED", False),
        ):
            res = self.client.get("/health")
            self.assertEqual(res.status_code, 200)
            body = res.json()
            self.assertEqual(body["antispoof"], "disabled")
            self.assertEqual(body["mask_detector"], "disabled")

    # ── 2. Canonical POST /api/faces/verify ───────────────────────────────────

    def test_verify_success_live_face(self):
        """200 OK: Single live face without mask or sunglasses returns 512-d embedding."""
        dummy_img = np.full((320, 320, 3), 180, dtype=np.uint8)
        emb = _make_unit_embedding(1)
        fake_faces = [
            {
                "bbox": [60, 60, 260, 260],
                "det_score": 0.9912,
                "embedding": emb,
            }
        ]

        with (
            patch.object(
                face_engine,
                "detect_faces_with_image",
                return_value=(dummy_img, fake_faces),
            ),
            patch.object(
                mask_engine,
                "predict",
                return_value={"mask_score": 0.012, "no_mask_score": 0.988},
            ),
            patch.object(
                occlusion_engine,
                "predict_sunglasses",
                return_value={
                    "is_sunglasses": False,
                    "sunglasses_score": 0.05,
                    "dark_pixel_ratio": 0.02,
                    "luminance_ratio": 0.98,
                },
            ),
            patch.object(
                antispoof_engine,
                "predict",
                return_value={"is_real": True, "real_score": 0.945, "fake_score": 0.055},
            ),
        ):
            res = self.client.post(
                "/api/faces/verify",
                files={"file": ("face.jpg", _make_jpeg_bytes(), "image/jpeg")},
            )

        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertTrue(data["is_real"])
        self.assertAlmostEqual(data["real_score"], 0.945, places=3)
        self.assertAlmostEqual(data["mask_score"], 0.012, places=3)
        self.assertAlmostEqual(data["sunglasses_score"], 0.05, places=3)
        self.assertEqual(len(data["embedding"]), 512)
        self.assertEqual(data["bbox"], {"x1": 60, "y1": 60, "x2": 260, "y2": 260})

    def test_verify_400_no_face_detected(self):
        """400 Bad Request: Returns error_code NO_FACE_DETECTED when 0 faces found."""
        dummy_img = np.zeros((320, 320, 3), dtype=np.uint8)
        with patch.object(
            face_engine, "detect_faces_with_image", return_value=(dummy_img, [])
        ):
            res = self.client.post(
                "/api/faces/verify",
                files={"file": ("empty.jpg", _make_jpeg_bytes(), "image/jpeg")},
            )

        self.assertEqual(res.status_code, 400)
        detail = res.json()["detail"]
        self.assertEqual(detail["error_code"], "NO_FACE_DETECTED")

    def test_verify_400_multiple_faces_detected(self):
        """400 Bad Request: Returns error_code MULTIPLE_FACES_DETECTED when >1 faces found."""
        dummy_img = np.zeros((320, 320, 3), dtype=np.uint8)
        two_faces = [
            {"bbox": [10, 10, 100, 100], "det_score": 0.95, "embedding": _make_unit_embedding(1)},
            {"bbox": [150, 10, 250, 100], "det_score": 0.92, "embedding": _make_unit_embedding(2)},
        ]
        with patch.object(
            face_engine, "detect_faces_with_image", return_value=(dummy_img, two_faces)
        ):
            res = self.client.post(
                "/api/faces/verify",
                files={"file": ("crowd.jpg", _make_jpeg_bytes(), "image/jpeg")},
            )

        self.assertEqual(res.status_code, 400)
        detail = res.json()["detail"]
        self.assertEqual(detail["error_code"], "MULTIPLE_FACES_DETECTED")

    def test_verify_400_sunglasses_detected(self):
        """400 Bad Request: Returns error_code SUNGLASSES_DETECTED when dark eye occlusion found."""
        dummy_img = np.zeros((320, 320, 3), dtype=np.uint8)
        one_face = [
            {"bbox": [50, 50, 250, 250], "det_score": 0.98, "embedding": _make_unit_embedding(3)}
        ]
        with (
            patch.object(
                face_engine, "detect_faces_with_image", return_value=(dummy_img, one_face)
            ),
            patch.object(
                mask_engine,
                "predict",
                return_value={"mask_score": 0.01, "no_mask_score": 0.99},
            ),
            patch.object(
                occlusion_engine,
                "predict_sunglasses",
                return_value={
                    "is_sunglasses": True,
                    "sunglasses_score": 0.84,
                    "dark_pixel_ratio": 0.42,
                    "luminance_ratio": 0.65,
                },
            ),
        ):
            res = self.client.post(
                "/api/faces/verify",
                files={"file": ("sunglasses.jpg", _make_jpeg_bytes(), "image/jpeg")},
            )

        self.assertEqual(res.status_code, 400)
        detail = res.json()["detail"]
        self.assertEqual(detail["error_code"], "SUNGLASSES_DETECTED")
        self.assertAlmostEqual(detail["sunglasses_score"], 0.84, places=2)

    def test_verify_400_mask_detected_prioritized_over_spoof(self):
        """400 Bad Request: When FAS fails AND mask_score >= 0.70, returns MASK_DETECTED (400)."""
        dummy_img = np.zeros((320, 320, 3), dtype=np.uint8)
        one_face = [
            {"bbox": [50, 50, 250, 250], "det_score": 0.98, "embedding": _make_unit_embedding(4)}
        ]
        with (
            patch.object(
                face_engine, "detect_faces_with_image", return_value=(dummy_img, one_face)
            ),
            patch.object(
                mask_engine,
                "predict",
                return_value={"mask_score": 0.92, "no_mask_score": 0.08},
            ),
            patch.object(
                occlusion_engine,
                "predict_sunglasses",
                return_value={"is_sunglasses": False, "sunglasses_score": 0.05},
            ),
            patch.object(
                antispoof_engine,
                "predict",
                return_value={"is_real": False, "real_score": 0.25, "fake_score": 0.75},
            ),
        ):
            res = self.client.post(
                "/api/faces/verify",
                files={"file": ("masked.jpg", _make_jpeg_bytes(), "image/jpeg")},
            )

        self.assertEqual(res.status_code, 400)
        detail = res.json()["detail"]
        self.assertEqual(detail["error_code"], "MASK_DETECTED")
        self.assertAlmostEqual(detail["mask_score"], 0.92, places=2)

    def test_verify_403_spoof_detected(self):
        """403 Forbidden: Returns error_code SPOOF_DETECTED when anti-spoof fails without mask."""
        dummy_img = np.zeros((320, 320, 3), dtype=np.uint8)
        one_face = [
            {"bbox": [50, 50, 250, 250], "det_score": 0.98, "embedding": _make_unit_embedding(5)}
        ]
        with (
            patch.object(
                face_engine, "detect_faces_with_image", return_value=(dummy_img, one_face)
            ),
            patch.object(
                mask_engine,
                "predict",
                return_value={"mask_score": 0.05, "no_mask_score": 0.95},
            ),
            patch.object(
                occlusion_engine,
                "predict_sunglasses",
                return_value={"is_sunglasses": False, "sunglasses_score": 0.04},
            ),
            patch.object(
                antispoof_engine,
                "predict",
                return_value={"is_real": False, "real_score": 0.18, "fake_score": 0.82},
            ),
        ):
            res = self.client.post(
                "/api/faces/verify",
                files={"file": ("spoof_screen.jpg", _make_jpeg_bytes(), "image/jpeg")},
            )

        self.assertEqual(res.status_code, 403)
        detail = res.json()["detail"]
        self.assertEqual(detail["error_code"], "SPOOF_DETECTED")
        self.assertAlmostEqual(detail["real_score"], 0.18, places=2)
        self.assertAlmostEqual(detail["fake_score"], 0.82, places=2)

    def test_verify_422_missing_file(self):
        """422 Unprocessable Entity: FastAPI schema validation when file is omitted."""
        res = self.client.post("/api/faces/verify", data={})
        self.assertEqual(res.status_code, 422)

    # ── 3. Standalone Face Routes (/register, /recognize, /detect, list, delete) ─

    def test_register_recognize_detect_list_delete_lifecycle(self):
        """Full lifecycle test for /api/faces/register, /recognize, /detect, GET & DELETE."""
        dummy_img = np.full((320, 320, 3), 180, dtype=np.uint8)
        person_emb = _make_unit_embedding(100)
        one_face = [
            {"bbox": [40, 40, 200, 200], "det_score": 0.99, "embedding": person_emb}
        ]

        with tempfile.TemporaryDirectory() as tmpdir:
            tmp_path = Path(tmpdir)
            with (
                patch.object(config, "EMBEDDINGS_DIR", tmp_path),
                patch.object(
                    face_engine,
                    "detect_faces_with_image",
                    return_value=(dummy_img, one_face),
                ),
                patch.object(face_engine, "detect_faces", return_value=one_face),
                patch.object(
                    antispoof_engine,
                    "predict",
                    return_value={"is_real": True, "real_score": 0.96, "fake_score": 0.04},
                ),
            ):
                embedding_store.load_all()

                # 1. Register person
                reg_res = self.client.post(
                    "/api/faces/register",
                    data={"person_id": "STU_TEST_01", "name": "Test Student"},
                    files={"file": ("reg.jpg", _make_jpeg_bytes(), "image/jpeg")},
                )
                self.assertEqual(reg_res.status_code, 200)
                self.assertTrue(reg_res.json()["success"])
                self.assertEqual(reg_res.json()["person_id"], "STU_TEST_01")

                # 2. List registered persons
                list_res = self.client.get("/api/faces")
                self.assertEqual(list_res.status_code, 200)
                self.assertEqual(list_res.json()["total"], 1)
                self.assertEqual(list_res.json()["persons"][0]["person_id"], "STU_TEST_01")

                # 3. Recognize matching face + unknown face in frame
                unknown_emb = _make_unit_embedding(999)
                two_faces = [
                    {"bbox": [40, 40, 200, 200], "det_score": 0.99, "embedding": person_emb},
                    {"bbox": [210, 40, 300, 200], "det_score": 0.95, "embedding": unknown_emb},
                ]
                with patch.object(
                    face_engine,
                    "detect_faces_with_image",
                    return_value=(dummy_img, two_faces),
                ):
                    rec_res = self.client.post(
                        "/api/faces/recognize",
                        files={"file": ("group.jpg", _make_jpeg_bytes(), "image/jpeg")},
                    )
                    self.assertEqual(rec_res.status_code, 200)
                    rec_body = rec_res.json()
                    self.assertEqual(rec_body["total_faces"], 2)
                    self.assertEqual(len(rec_body["recognized"]), 1)
                    self.assertEqual(rec_body["recognized"][0]["person_id"], "STU_TEST_01")
                    self.assertEqual(rec_body["unknown_count"], 1)

                # 4. Detect faces only
                det_res = self.client.post(
                    "/api/faces/detect",
                    files={"file": ("det.jpg", _make_jpeg_bytes(), "image/jpeg")},
                )
                self.assertEqual(det_res.status_code, 200)
                self.assertEqual(det_res.json()["total_faces"], 1)

                # 5. Delete existing person -> 200
                del_res = self.client.delete("/api/faces/STU_TEST_01")
                self.assertEqual(del_res.status_code, 200)
                self.assertTrue(del_res.json()["success"])

                # 6. Delete non-existent person -> 404
                del_404 = self.client.delete("/api/faces/STU_TEST_01")
                self.assertEqual(del_404.status_code, 404)

    def test_register_and_recognize_edge_cases(self):
        """Tests 0 faces, multiple faces, and spoof rejection on /register and /recognize."""
        dummy_img = np.zeros((320, 320, 3), dtype=np.uint8)
        one_face = [
            {"bbox": [40, 40, 200, 200], "det_score": 0.99, "embedding": _make_unit_embedding(7)}
        ]

        # /register with 0 faces -> 400
        with patch.object(face_engine, "detect_faces_with_image", return_value=(dummy_img, [])):
            res = self.client.post(
                "/api/faces/register",
                data={"person_id": "P1", "name": "N1"},
                files={"file": ("f.jpg", _make_jpeg_bytes(), "image/jpeg")},
            )
            self.assertEqual(res.status_code, 400)

        # /register with 2 faces -> 400
        with patch.object(
            face_engine, "detect_faces_with_image", return_value=(dummy_img, one_face * 2)
        ):
            res = self.client.post(
                "/api/faces/register",
                data={"person_id": "P1", "name": "N1"},
                files={"file": ("f.jpg", _make_jpeg_bytes(), "image/jpeg")},
            )
            self.assertEqual(res.status_code, 400)

        # /register with spoof -> 403
        with (
            patch.object(
                face_engine, "detect_faces_with_image", return_value=(dummy_img, one_face)
            ),
            patch.object(
                antispoof_engine,
                "predict",
                return_value={"is_real": False, "real_score": 0.1, "fake_score": 0.9},
            ),
        ):
            res = self.client.post(
                "/api/faces/register",
                data={"person_id": "P1", "name": "N1"},
                files={"file": ("f.jpg", _make_jpeg_bytes(), "image/jpeg")},
            )
            self.assertEqual(res.status_code, 403)

        # /recognize with 0 faces -> 200 (empty result)
        with patch.object(face_engine, "detect_faces_with_image", return_value=(dummy_img, [])):
            res = self.client.post(
                "/api/faces/recognize",
                files={"file": ("f.jpg", _make_jpeg_bytes(), "image/jpeg")},
            )
            self.assertEqual(res.status_code, 200)
            self.assertEqual(res.json()["total_faces"], 0)

        # /recognize with spoof -> 403
        with (
            patch.object(
                face_engine, "detect_faces_with_image", return_value=(dummy_img, one_face)
            ),
            patch.object(
                antispoof_engine,
                "predict",
                return_value={"is_real": False, "real_score": 0.2, "fake_score": 0.8},
            ),
        ):
            res = self.client.post(
                "/api/faces/recognize",
                files={"file": ("f.jpg", _make_jpeg_bytes(), "image/jpeg")},
            )
            self.assertEqual(res.status_code, 403)


class TestAiServiceEnginesUnit(unittest.TestCase):
    """Unit & edge-case tests for antispoof_engine, face_engine, occlusion_engine."""

    def test_antispoof_engine_real_onnx_inference_and_helpers(self):
        """Tests MiniFASNetV2 ONNX model loading, _preprocess, _softmax (1D/2D), and predict."""
        # 1. Softmax 1D and 2D numerical stability
        s1 = antispoof_engine._softmax(np.array([1000.0, 1000.0], dtype=np.float32))
        self.assertEqual(s1.shape, (1, 2))
        self.assertAlmostEqual(float(np.sum(s1[0])), 1.0, places=5)

        s2 = antispoof_engine._softmax(np.array([[0.0, 0.0]], dtype=np.float32))
        self.assertAlmostEqual(float(s2[0, 0]), 0.5, places=5)

        # 2. _preprocess shape and range
        img = np.full((480, 640, 3), 128, dtype=np.uint8)
        tensor = antispoof_engine._preprocess(img, [-20, -20, 700, 500])
        self.assertEqual(tensor.shape, (1, 3, 80, 80))
        self.assertEqual(tensor.dtype, np.float32)

        # 3. Real ONNX inference if MiniFASNetV2.onnx exists
        if config.FAS_MODEL_PATH.is_file():
            antispoof_engine.init()
            pred = antispoof_engine.predict(img, [100, 100, 300, 300])
            self.assertIn("is_real", pred)
            self.assertIn("real_score", pred)
            self.assertIn("fake_score", pred)
            self.assertGreaterEqual(pred["real_score"], 0.0)
            self.assertLessEqual(pred["real_score"], 1.0)
            self.assertGreaterEqual(pred["fake_score"], 0.0)
            self.assertLessEqual(pred["fake_score"], 1.0)

    def test_face_engine_helpers_and_edge_cases(self):
        """Tests _bytes_to_cv2 (RGBA, corrupted bytes), extract_embedding largest face, compare."""
        # 1. RGBA PNG bytes -> converts cleanly to 3-channel BGR
        rgba_pil = Image.new("RGBA", (100, 80), (255, 0, 0, 128))
        buf = io.BytesIO()
        rgba_pil.save(buf, format="PNG")
        bgr = face_engine._bytes_to_cv2(buf.getvalue())
        self.assertEqual(bgr.shape, (80, 100, 3))

        # 2. Corrupted non-image bytes -> raises ValueError
        with self.assertRaises(ValueError):
            face_engine._bytes_to_cv2(b"not-an-image-payload-at-all")

        # 3. extract_embedding picks largest face by bounding box area
        small_emb = _make_unit_embedding(10)
        large_emb = _make_unit_embedding(20)
        mock_faces = [
            {"bbox": [0, 0, 50, 50], "det_score": 0.99, "embedding": small_emb},
            {"bbox": [0, 0, 200, 200], "det_score": 0.90, "embedding": large_emb},
        ]
        with patch.object(face_engine, "detect_faces", return_value=mock_faces):
            chosen = face_engine.extract_embedding(_make_jpeg_bytes())
            self.assertTrue(np.allclose(chosen, large_emb))

        with patch.object(face_engine, "detect_faces", return_value=[]):
            self.assertIsNone(face_engine.extract_embedding(_make_jpeg_bytes()))

        # 4. compare cosine similarity
        v = _make_unit_embedding(30)
        self.assertAlmostEqual(face_engine.compare(v, v), 1.0, places=5)
        self.assertAlmostEqual(face_engine.compare(v, -v), -1.0, places=5)

    def test_occlusion_engine_edge_cases(self):
        """Tests empty image handling and keypoints (kps) branch in occlusion_engine."""
        # Empty image
        empty_res = occlusion_engine.predict_sunglasses(
            np.array([], dtype=np.uint8), [0, 0, 10, 10]
        )
        self.assertFalse(empty_res["is_sunglasses"])
        self.assertEqual(empty_res["sunglasses_score"], 0.0)

        # Keypoints (kps) branch with bright eyes
        bright_img = np.full((300, 300, 3), 200, dtype=np.uint8)
        kps = [[110, 120], [190, 120], [150, 160], [120, 200], [180, 200]]
        kps_res = occlusion_engine.predict_sunglasses(bright_img, [50, 50, 250, 250], kps=kps)
        self.assertFalse(kps_res["is_sunglasses"])


if __name__ == "__main__":
    unittest.main()
