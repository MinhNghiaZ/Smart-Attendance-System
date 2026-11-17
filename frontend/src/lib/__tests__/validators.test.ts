import { describe, it, expect } from 'vitest';
import {
  loginSchema,
  imageUploadSchema,
  coordinatesSchema,
  checkinSchema,
  formatZodErrors,
} from '../validators';

describe('Zod Validators & Boundary Schemas (validators.ts)', () => {
  describe('loginSchema', () => {
    it('accepts valid username and password', () => {
      const res = loginSchema.safeParse({
        username: 'stu_2211001',
        password: 'Password123',
      });
      expect(res.success).toBe(true);
    });

    it('accepts identifier boundaries including email and passwords of six characters', () => {
      for (const username of ['abc', 'a'.repeat(100), 'student@eiu.edu.vn']) {
        expect(loginSchema.safeParse({ username, password: '123456' }).success).toBe(true);
      }
    });

    it('rejects empty, too short (<3), or too long (>100) usernames and short (<6) passwords', () => {
      expect(loginSchema.safeParse({ username: '', password: '123456' }).success).toBe(
        false,
      );
      expect(loginSchema.safeParse({ username: 'ab', password: '123456' }).success).toBe(
        false,
      );
      expect(
        loginSchema.safeParse({ username: 'a'.repeat(101), password: '123456' }).success,
      ).toBe(false);
      expect(loginSchema.safeParse({ username: 'admin', password: '123' }).success).toBe(
        false,
      );
    });
  });

  describe('imageUploadSchema', () => {
    it('accepts valid data:image/* base64 and raw base64 strings within 5MB', () => {
      expect(
        imageUploadSchema.safeParse({
          imageBase64: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/',
        }).success,
      ).toBe(true);

      expect(
        imageUploadSchema.safeParse({
          imageBase64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
        }).success,
      ).toBe(true);
    });

    it('rejects empty strings, invalid non-base64 strings, and payloads > 5MB', () => {
      expect(imageUploadSchema.safeParse({ imageBase64: '' }).success).toBe(false);
      expect(
        imageUploadSchema.safeParse({ imageBase64: 'http://evil.com/script.js' }).success,
      ).toBe(false);

      // > 5MB base64 string (~6.7M chars)
      const oversized = 'data:image/jpeg;base64,' + 'A'.repeat(7 * 1024 * 1024);
      const res = imageUploadSchema.safeParse({ imageBase64: oversized });
      expect(res.success).toBe(false);
    });
  });

  describe('coordinatesSchema & checkinSchema', () => {
    it('validates GPS boundaries (-90..90 lat, -180..180 lng)', () => {
      expect(
        coordinatesSchema.safeParse({ latitude: 11.0528, longitude: 106.6661 }).success,
      ).toBe(true);
      expect(
        coordinatesSchema.safeParse({ latitude: -90, longitude: -180 }).success,
      ).toBe(true);
      expect(
        coordinatesSchema.safeParse({ latitude: 90, longitude: 180 }).success,
      ).toBe(true);

      expect(
        coordinatesSchema.safeParse({ latitude: 90.001, longitude: 106 }).success,
      ).toBe(false);
      expect(
        coordinatesSchema.safeParse({ latitude: -91, longitude: 106 }).success,
      ).toBe(false);
      expect(
        coordinatesSchema.safeParse({ latitude: 10, longitude: 180.1 }).success,
      ).toBe(false);
    });

    it('validates checkinSchema and formats Zod errors into FieldError[]', () => {
      const valid = checkinSchema.safeParse({
        session_id: '0195f3a0-0000-7000-8000-000000000001',
        latitude: 11.05,
        longitude: 106.66,
      });
      expect(valid.success).toBe(true);

      const invalid = checkinSchema.safeParse({
        session_id: '',
        latitude: 120,
        longitude: -200,
      });
      expect(invalid.success).toBe(false);
      if (!invalid.success) {
        const formatted = formatZodErrors(invalid.error);
        expect(formatted.length).toBeGreaterThanOrEqual(3);
        expect(formatted.map((f) => f.field)).toContain('session_id');
      }
    });
  });
});
