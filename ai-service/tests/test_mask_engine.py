import os
import unittest
import cv2
import numpy as np

from app import config, mask_engine


class TestMaskEngine(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        mask_engine.init()

    def test_init_loaded(self):
        """Verify model initializes and exposes ONNX session."""
        session = mask_engine._get_session()
        self.assertIsNotNone(session)
        self.assertEqual(len(session.get_inputs()), 1)
        self.assertEqual(len(session.get_outputs()), 1)

    def test_predict_unmasked_image(self):
        """Verify test_win.jpg (unmasked face) produces low mask_score and high no_mask_score."""
        test_img_path = str(config.DATA_DIR / "test_win.jpg")
        if not os.path.isfile(test_img_path):
            self.skipTest(f"Sample image {test_img_path} not found")

        img = cv2.imread(test_img_path)
        self.assertIsNotNone(img)

        # Exact face bbox for test_win.jpg detected by SCRFD
        result = mask_engine.predict(img, [488, 208, 752, 558])
        self.assertIn("mask_score", result)
        self.assertIn("no_mask_score", result)

        self.assertLess(result["mask_score"], 0.15)
        self.assertGreater(result["no_mask_score"], 0.85)

    def test_preprocess_out_of_bounds_clamping(self):
        """Verify preprocessing clamps negative or out-of-boundary bounding boxes safely."""
        dummy_img = np.zeros((480, 640, 3), dtype=np.uint8)
        tensor = mask_engine._preprocess(dummy_img, [-100, -50, 800, 900])

        self.assertEqual(tensor.shape, (1, 224, 224, 3))
        self.assertEqual(tensor.dtype, np.float32)
        # Values should be normalized within [-1.0, 1.0]
        self.assertTrue(np.all(tensor >= -1.0) and np.all(tensor <= 1.0))

    def test_fail_fast_missing_model(self):
        """Verify init raises RuntimeError if specified model file is missing."""
        with self.assertRaises(RuntimeError):
            mask_engine.init(model_path="/non/existent/path/mask_model.onnx", force_reload=True)


if __name__ == "__main__":
    unittest.main()
