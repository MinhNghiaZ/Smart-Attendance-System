"""Regression tests for the internal-only, stateless inference boundary."""
import os
import unittest
from unittest.mock import patch

# Reuse the test-only InsightFace stub (no model downloads).
import test_ai_service
from fastapi.testclient import TestClient
import main


class TestSecurity(unittest.TestCase):
    def setUp(self):
        self.key = 'test-only-internal-key-' + 'a' * 32
        self.env = patch.dict(os.environ, {'AI_SERVICE_API_KEY': self.key})
        self.env.start()
        self.addCleanup(self.env.stop)
        self.client = TestClient(main.app)

    def test_inference_requires_key_before_processing(self):
        for headers in ({}, {'X-AI-Service-Key': 'wrong'}):
            with self.subTest(headers=headers), patch.object(main.face_engine, 'detect_faces_with_image') as detect:
                response = self.client.post('/api/faces/verify', headers=headers, files={'file': ('face.jpg', b'fake', 'image/jpeg')})
                self.assertEqual(response.status_code, 401)
                detect.assert_not_called()

    def test_valid_key_reaches_validation(self):
        response = self.client.post('/api/faces/verify', headers={'X-AI-Service-Key': self.key})
        self.assertEqual(response.status_code, 422)

    def test_legacy_storage_routes_are_removed(self):
        for method, path in [('get', '/api/faces'), ('post', '/api/faces/register'), ('post', '/api/faces/recognize'), ('post', '/api/faces/detect'), ('delete', '/api/faces/person')]:
            with self.subTest(path=path):
                self.assertEqual(getattr(self.client, method)(path).status_code, 404)

    def test_health_does_not_enable_browser_cors(self):
        response = self.client.get('/health', headers={'Origin': 'https://example.org'})
        self.assertEqual(response.status_code, 200)
        self.assertNotIn('access-control-allow-origin', response.headers)

    def test_missing_configuration_fails_closed(self):
        with patch.dict(os.environ, {'AI_SERVICE_API_KEY': ''}):
            response = self.client.post('/api/faces/verify', files={'file': ('face.jpg', b'fake')})
            self.assertEqual(response.status_code, 503)

    def test_startup_rejects_missing_key_before_loading_models(self):
        with patch.dict(os.environ, {'AI_SERVICE_API_KEY': ''}), patch.object(main.face_engine, 'init') as init:
            with self.assertRaisesRegex(RuntimeError, 'AI_SERVICE_API_KEY'):
                with TestClient(main.app):
                    pass
            init.assert_not_called()

    def test_corrupt_image_returns_client_error(self):
        with patch.object(main.face_engine, 'detect_faces_with_image', side_effect=ValueError('decode failed')):
            response = self.client.post('/api/faces/verify', headers={'X-AI-Service-Key': self.key}, files={'file': ('face.jpg', b'bad', 'image/jpeg')})
            self.assertEqual(response.status_code, 400)

    def test_oversized_file_is_rejected_before_inference(self):
        with patch.object(main.face_engine, 'detect_faces_with_image') as detect:
            response = self.client.post('/api/faces/verify', headers={'X-AI-Service-Key': self.key}, files={'file': ('face.jpg', b'x' * (5 * 1024 * 1024 + 1), 'image/jpeg')})
            self.assertEqual(response.status_code, 413)
            detect.assert_not_called()
