import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

/** Byte layout constants for the encrypted file header (AES-256-GCM). */
const IV_LENGTH = 12; // AES-GCM recommended 96-bit IV
const TAG_LENGTH = 16; // GCM authentication tag length (128-bit)
const HEADER_LENGTH = IV_LENGTH + TAG_LENGTH; // 28 bytes total

/**
 * AttendanceStorageService
 *
 * Manages AES-256-GCM encryption, atomic filesystem writes, and decryption of
 * captured attendance check-in images.
 *
 * Directory hierarchy:
 *   storage/attendance/<subject_code>/<YYYY-MM-DD>/<studentCode>_<attendanceId>_<timestamp>.enc
 */
@Injectable()
export class AttendanceStorageService implements OnModuleInit {
  private readonly logger = new Logger(AttendanceStorageService.name);

  private readonly storagePath: string;
  private readonly keyBuffer: Buffer;

  constructor(private readonly configService: ConfigService) {
    this.storagePath = this.configService.get<string>(
      'attendance.storagePath',
      'storage/attendance',
    );

    const hexKey = this.configService.get<string>(
      'biometrics.encryptionKey',
      '',
    );
    this.keyBuffer = Buffer.from(hexKey, 'hex');
  }

  onModuleInit(): void {
    this.ensureDirectory(this.storagePath);
    this.logger.log(
      `AttendanceStorageService ready. Storage: ${this.storagePath}`,
    );
  }

  /**
   * Encrypt and save an attendance check-in photo into `storage/attendance/<subject>/<date>/`.
   *
   * @param subjectCode   Subject code for directory naming (e.g. 'CS101').
   * @param sessionDate   Date of the session (e.g. '2026-08-17').
   * @param studentCode   Student username/MSSV or ID.
   * @param attendanceId  UUID of the attendance record.
   * @param imageBuffer   Raw image bytes from check-in. Zeroed after encryption.
   * @returns             The saved file path.
   */
  async saveAttendancePhoto(
    subjectCode: string,
    sessionDate: Date | string,
    studentCode: string,
    attendanceId: string,
    imageBuffer: Buffer,
  ): Promise<string> {
    const sanitizedSubject = (subjectCode || 'GENERAL').replace(
      /[^a-zA-Z0-9_-]/g,
      '_',
    );
    const dt =
      sessionDate instanceof Date ? sessionDate : new Date(sessionDate);
    const dateStr = !isNaN(dt.getTime())
      ? dt.toISOString().slice(0, 10)
      : new Date().toISOString().slice(0, 10);
    const sanitizedStudent = (studentCode || 'unknown').replace(
      /[^a-zA-Z0-9_-]/g,
      '_',
    );

    const targetDir = path.join(this.storagePath, sanitizedSubject, dateStr);
    this.ensureDirectory(targetDir);

    const filename = `${sanitizedStudent}_${attendanceId}_${Date.now()}.enc`;
    const targetPath = path.join(targetDir, filename);

    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.keyBuffer, iv);

    const ciphertext = Buffer.concat([
      cipher.update(imageBuffer),
      cipher.final(),
    ]);
    const authTag = cipher.getAuthTag();

    // Assemble self-contained encrypted payload: [IV][AuthTag][Ciphertext]
    const payload = Buffer.concat([iv, authTag, ciphertext]);

    // Zero out plaintext buffer in memory
    imageBuffer.fill(0);

    await this.writeAtomic(targetPath, payload);

    // Normalize forward slashes for DB storage
    return targetPath.replace(/\\/g, '/');
  }

  /**
   * Decrypt and retrieve an attendance check-in photo.
   *
   * @param encryptedFilePath Absolute or relative path to the `.enc` file.
   * @returns Decrypted image Buffer.
   */
  async decryptAttendancePhoto(encryptedFilePath: string): Promise<Buffer> {
    const resolvedPath = path.isAbsolute(encryptedFilePath)
      ? encryptedFilePath
      : path.join(process.cwd(), encryptedFilePath);

    if (!fs.existsSync(resolvedPath)) {
      throw new Error(
        `AttendanceStorageService: encrypted file not found: ${encryptedFilePath}`,
      );
    }

    const raw = fs.readFileSync(resolvedPath);

    if (raw.length < HEADER_LENGTH) {
      throw new Error(
        `AttendanceStorageService: file too short to contain a valid header: ${encryptedFilePath}`,
      );
    }

    const iv = raw.subarray(0, IV_LENGTH);
    const authTag = raw.subarray(IV_LENGTH, HEADER_LENGTH);
    const ciphertext = raw.subarray(HEADER_LENGTH);

    const decipher = crypto.createDecipheriv('aes-256-gcm', this.keyBuffer, iv);
    decipher.setAuthTag(authTag);

    try {
      return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    } catch {
      throw new Error(
        `AttendanceStorageService: GCM authentication failed for ${encryptedFilePath}. ` +
          `The file may have been tampered with or the encryption key has changed.`,
      );
    }
  }

  /**
   * Delete an attendance photo from disk.
   */
  async deleteAttendancePhoto(encryptedFilePath: string): Promise<void> {
    if (!encryptedFilePath) return;
    const resolvedPath = path.isAbsolute(encryptedFilePath)
      ? encryptedFilePath
      : path.join(process.cwd(), encryptedFilePath);

    try {
      if (fs.existsSync(resolvedPath)) {
        fs.unlinkSync(resolvedPath);
        this.logger.log(`Deleted attendance photo: ${resolvedPath}`);
      }
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code !== 'ENOENT') {
        this.logger.warn(
          `Failed to delete attendance photo ${resolvedPath}: ${(err as Error).message}`,
        );
      }
    }
  }

  private ensureDirectory(dirPath: string): void {
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true, mode: 0o700 });
    }
  }

  private async writeAtomic(targetPath: string, data: Buffer): Promise<void> {
    const tmpPath = targetPath + '.tmp';

    await new Promise<void>((resolve, reject) => {
      const fd = fs.openSync(tmpPath, 'w', 0o600);
      try {
        fs.writeSync(fd, data);
        fs.fsyncSync(fd);
        fs.closeSync(fd);
        resolve();
      } catch (err) {
        fs.closeSync(fd);
        reject(err);
      }
    });

    fs.renameSync(tmpPath, targetPath);

    try {
      fs.chmodSync(targetPath, 0o600);
    } catch {
      // Non-POSIX systems (Windows dev env): safe to ignore
    }
  }
}
