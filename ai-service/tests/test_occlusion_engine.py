import unittest
from pathlib import Path
import cv2
import numpy as np
from app import config, occlusion_engine


class TestOcclusionEngine(unittest.TestCase):
    def test_dark_lenses_with_landmarks(self):
        img = np.full((200, 200, 3), 180, dtype=np.uint8)
        img[80:100, 55:85] = 15
        img[80:100, 115:145] = 15
        result = occlusion_engine.predict_sunglasses(img, [20, 20, 180, 180], [[70, 90], [130, 90]])
        self.assertTrue(result["is_sunglasses"])
        self.assertGreaterEqual(result["sunglasses_score"], 0.68)

    def test_bright_lenses_and_uniform_low_light_are_not_dark_occlusion(self):
        for brightness in (180, 40):
            with self.subTest(brightness=brightness):
                img = np.full((200, 200, 3), brightness, dtype=np.uint8)
                result = occlusion_engine.predict_sunglasses(img, [20, 20, 180, 180], [[70, 90], [130, 90]])
                self.assertFalse(result["is_sunglasses"])

    def test_bbox_fallback_detects_a_dark_eye_band(self):
        img = np.full((200, 200, 3), 180, dtype=np.uint8)
        img[80:101, 20:180] = 15
        self.assertTrue(occlusion_engine.predict_sunglasses(img, [20, 20, 180, 180])["is_sunglasses"])

    def test_predict_bare_face(self):
        """Verify test_win.jpg (bare face) produces low sunglasses score and is_sunglasses=False."""
        test_img_path = str(config.DATA_DIR / "test_win.jpg")
        if not Path(test_img_path).is_file():
            self.skipTest("Optional local face fixture is not available")
        img = cv2.imread(test_img_path)
        self.assertIsNotNone(img)

        result = occlusion_engine.predict_sunglasses(img, [488, 208, 752, 558])
        self.assertFalse(result["is_sunglasses"])
        self.assertLess(result["sunglasses_score"], 0.25)
        self.assertLess(result["dark_pixel_ratio"], 0.15)

    def test_predict_sunglasses_face(self):
        """Verify test_sunglasses.jpg correctly flags sunglasses."""
        test_img_path = str(config.DATA_DIR / "test_sunglasses.jpg")
        if not Path(test_img_path).is_file():
            self.skipTest("Optional local face fixture is not available")
        img = cv2.imread(test_img_path)
        self.assertIsNotNone(img)

        # Eye centers manually annotated for this optional local fixture.
        # The production verify route supplies detector landmarks as well as bbox.
        result = occlusion_engine.predict_sunglasses(
            img, [301, 224, 725, 648], [[430, 375], [585, 375]]
        )
        self.assertTrue(result["is_sunglasses"])
        self.assertGreater(result["sunglasses_score"], 0.65)
        self.assertGreater(result["dark_pixel_ratio"], 0.25)


if __name__ == "__main__":
    unittest.main()
