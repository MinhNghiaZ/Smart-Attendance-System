import { NextResponse } from 'next/server';
import { writeFile, mkdir } from 'fs/promises';
import { join } from 'path';
import { tmpdir } from 'os';
import { imageUploadSchema } from '@/lib/validators';
import { ErrorCode } from '@/lib/errors';

export async function POST(request: Request) {
  try {
    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({
        error: {
          code: ErrorCode.VALIDATION_ERROR,
          message: 'Đầu vào JSON không hợp lệ.'
        }
      }, { status: 400 });
    }

    // Validate request body using Zod schema
    const result = imageUploadSchema.safeParse(body);
    if (!result.success) {
      const fieldErrors = result.error.issues.map((err) => ({
        field: err.path.join('.'),
        message: err.message,
      }));
      return NextResponse.json({
        error: {
          code: ErrorCode.VALIDATION_ERROR,
          message: 'Dữ liệu ảnh không hợp lệ.',
          details: { fieldErrors }
        }
      }, { status: 400 });
    }

    const { imageBase64 } = result.data;

    // Validate MIME type (only JPEG/PNG)
    let mimeType = 'image/jpeg';
    const mimeMatch = imageBase64.match(/^data:(image\/\w+);base64,/);
    if (mimeMatch) {
      mimeType = mimeMatch[1];
    }

    if (mimeType !== 'image/jpeg' && mimeType !== 'image/png' && mimeType !== 'image/jpg') {
      return NextResponse.json({
        error: {
          code: ErrorCode.INVALID_FILE_TYPE,
          message: 'Định dạng file không được hỗ trợ. Chỉ chấp nhận JPEG/PNG.'
        }
      }, { status: 400 });
    }

    // Extract the base64 data (remove data:image/jpeg;base64, prefix if present)
    const base64Data = imageBase64.replace(/^data:image\/\w+;base64,/, '');
    const buffer = Buffer.from(base64Data, 'base64');

    // Ensure temp directory exists (use system temp to avoid Next.js dev watcher loop)
    const tempDir = join(tmpdir(), 'smart_attendance_temp');
    try {
      await mkdir(tempDir, { recursive: true });
    } catch (err) {
      // ignore if directory already exists
    }

    // Create a unique filename
    const extension = mimeType === 'image/png' ? 'png' : 'jpg';
    const filename = `checkin_${Date.now()}.${extension}`;
    const filepath = join(tempDir, filename);

    // Save the file
    await writeFile(filepath, buffer);

    return NextResponse.json({ 
      success: true, 
      message: 'Image saved successfully to temp folder',
      filepath 
    });
  } catch (error) {
    console.error('Error saving image:', error);
    return NextResponse.json({
      error: {
        code: ErrorCode.SERVER_ERROR,
        message: 'Máy chủ gặp sự cố khi xử lý ảnh.'
      }
    }, { status: 500 });
  }
}
