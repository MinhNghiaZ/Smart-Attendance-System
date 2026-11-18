import unittest
from app.face_orientation import is_facing_camera


class TestFaceOrientation(unittest.TestCase):
    def test_frontal_and_mirrored(self):
        points = [[100, 100], [200, 100], [150, 150], [125, 190], [175, 190]]
        self.assertTrue(is_facing_camera(points))
        self.assertTrue(is_facing_camera([[600 - x * 2, y * 2] for x, y in points]))

    def test_slight_turn(self):
        self.assertTrue(is_facing_camera([[100, 100], [200, 100], [182, 150], [125, 190], [175, 190]]))

    def test_turns_and_pitch(self):
        for nose in ([115, 150], [185, 150], [150, 105], [150, 185]):
            with self.subTest(nose=nose):
                self.assertFalse(is_facing_camera([[100, 100], [200, 100], nose, [125, 190], [175, 190]]))

    def test_invalid_landmarks(self):
        for points in (None, [], [[1, 1]] * 5, [[float('nan'), 1]] * 5):
            self.assertFalse(is_facing_camera(points))
