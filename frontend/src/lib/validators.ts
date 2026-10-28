/**
 * ✅ Validators — Zod schemas dùng chung toàn ứng dụng
 *
 * Sử dụng cho cả client-side validation (form) và server-side (API routes).
 */

import { z } from 'zod';

// ── Auth ───────────────────────────────────────────────────
export const loginSchema = z.object({
  username: z
    .string()
    .min(1, 'Vui lòng nhập tên đăng nhập hoặc email.')
    .min(3, 'Tên đăng nhập hoặc email phải có ít nhất 3 ký tự.')
    .max(100, 'Tên đăng nhập hoặc email tối đa 100 ký tự.'),
  password: z
    .string()
    .min(1, 'Vui lòng nhập mật khẩu.')
    .min(6, 'Mật khẩu phải có ít nhất 6 ký tự.'),
});

export type LoginInput = z.infer<typeof loginSchema>;

// ── Image Upload ───────────────────────────────────────────
const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

export const imageUploadSchema = z.object({
  imageBase64: z
    .string()
    .min(1, 'Không có dữ liệu ảnh.')
    .refine(
      (val) => val.startsWith('data:image/') || /^[A-Za-z0-9+/=]+$/.test(val.slice(0, 100)),
      'Định dạng ảnh không hợp lệ.',
    )
    .refine(
      (val) => {
        // Estimate base64 size: base64 length * 3/4
        const base64Part = val.replace(/^data:image\/\w+;base64,/, '');
        const estimatedSize = (base64Part.length * 3) / 4;
        return estimatedSize <= MAX_IMAGE_SIZE_BYTES;
      },
      `Kích thước ảnh vượt quá ${MAX_IMAGE_SIZE_BYTES / (1024 * 1024)}MB.`,
    ),
});

export type ImageUploadInput = z.infer<typeof imageUploadSchema>;

// ── GPS Coordinates ────────────────────────────────────────
export const coordinatesSchema = z.object({
  latitude: z
    .number()
    .min(-90, 'Latitude không hợp lệ.')
    .max(90, 'Latitude không hợp lệ.'),
  longitude: z
    .number()
    .min(-180, 'Longitude không hợp lệ.')
    .max(180, 'Longitude không hợp lệ.'),
});

export type CoordinatesInput = z.infer<typeof coordinatesSchema>;

// ── Checkin Request ────────────────────────────────────────
export const checkinSchema = z.object({
  session_id: z.string().min(1, 'Thiếu mã buổi học.'),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  // image sẽ là File riêng, validate bằng imageUploadSchema hoặc multipart
});

export type CheckinInput = z.infer<typeof checkinSchema>;

// ── Helper: Format Zod errors thành FieldError[] ───────────
export function formatZodErrors(error: z.ZodError): { field: string; message: string }[] {
  return error.issues.map((err) => ({
    field: err.path.join('.'),
    message: err.message,
  }));
}
