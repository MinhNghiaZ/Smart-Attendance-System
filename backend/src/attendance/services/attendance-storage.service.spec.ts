import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { AttendanceStorageService } from './attendance-storage.service';

const TEST_KEY = crypto.randomBytes(32).toString('hex');

function makeConfigService(storagePath: string): ConfigService {
  return {
    get: jest.fn((key: string, defaultValue?: any) => {
      if (key === 'attendance.storagePath') return storagePath;
      if (key === 'biometrics.encryptionKey') return TEST_KEY;
      return defaultValue;
    }),
  } as unknown as ConfigService;
}

describe('AttendanceStorageService', () => {
  let sut: AttendanceStorageService;
  let tempDir: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'att-storage-test-'));
    sut = new AttendanceStorageService(makeConfigService(tempDir));
    sut.onModuleInit();
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('should be defined', () => {
    expect(sut).toBeDefined();
  });

  it('should save encrypted attendance image in subject/date folder hierarchy', async () => {
    const rawImage = Buffer.from('fake-image-bytes-jpeg-data');
    const studentCode = 'SV2021001';
    const attendanceId = '01912345-6789-7000-8000-000000000001';
    const subjectCode = 'CS101';
    const sessionDate = '2026-08-17';

    const savedPath = await sut.saveAttendancePhoto(
      subjectCode,
      sessionDate,
      studentCode,
      attendanceId,
      rawImage,
    );

    expect(savedPath).toContain('CS101');
    expect(savedPath).toContain('2026-08-17');
    expect(savedPath).toContain(studentCode);
    expect(savedPath).toContain(attendanceId);
    expect(fs.existsSync(savedPath)).toBe(true);

    // Buffer should be zeroed in memory
    expect(rawImage.every((byte) => byte === 0)).toBe(true);

    // Decrypt and verify original payload
    const decrypted = await sut.decryptAttendancePhoto(savedPath);
    expect(decrypted.toString()).toBe('fake-image-bytes-jpeg-data');
  });

  it('should sanitize subject code and student code in file path', async () => {
    const rawImage = Buffer.from('test-data');
    const savedPath = await sut.saveAttendancePhoto(
      'CS 101 / Intro!',
      new Date('2026-09-01T08:00:00Z'),
      'student/123*',
      'att-id-1',
      rawImage,
    );

    expect(savedPath).toContain('CS_101___Intro_');
    expect(savedPath).toContain('student_123_');
    expect(fs.existsSync(savedPath)).toBe(true);
  });

  it('should throw error when decrypting tampered file', async () => {
    const rawImage = Buffer.from('valid-content');
    const savedPath = await sut.saveAttendancePhoto(
      'MATH',
      '2026-08-17',
      'SV01',
      'att-1',
      rawImage,
    );

    // Tamper the file (modify the ciphertext)
    const fileBytes = fs.readFileSync(savedPath);
    fileBytes[fileBytes.length - 1] ^= 0xff;
    fs.writeFileSync(savedPath, fileBytes);

    await expect(sut.decryptAttendancePhoto(savedPath)).rejects.toThrow(
      /GCM authentication failed/,
    );
  });

  it('should delete file safely', async () => {
    const rawImage = Buffer.from('delete-me');
    const savedPath = await sut.saveAttendancePhoto(
      'PHY',
      '2026-08-17',
      'SV02',
      'att-2',
      rawImage,
    );

    expect(fs.existsSync(savedPath)).toBe(true);
    await sut.deleteAttendancePhoto(savedPath);
    expect(fs.existsSync(savedPath)).toBe(false);

    // Deleting non-existent file should not throw
    await expect(sut.deleteAttendancePhoto(savedPath)).resolves.not.toThrow();
  });
});
