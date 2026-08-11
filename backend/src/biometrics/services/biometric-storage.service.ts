import {
  Injectable,
  Logger,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

/** Byte layout constants for the encrypted file header. */
const IV_LENGTH = 12;    // AES-GCM recommended 96-bit IV
const TAG_LENGTH = 16;   // GCM authentication tag length (128-bit)
const HEADER_LENGTH = IV_LENGTH + TAG_LENGTH; // 28 bytes total

/**
 * BiometricStorageService
 *
 * Manages AES-256-GCM encryption, atomic filesystem writes, and decryption of
 * student reference biometric images.
 *
 * Encrypted file layout on disk
 * ─────────────────────────────
 * ┌──────────────────┬─────────────────────┬───────────────────────────────┐
 * │  IV  (12 bytes)  │ Auth Tag (16 bytes)  │ Ciphertext  (N bytes)         │
 * └──────────────────┴─────────────────────┴───────────────────────────────┘
 *   0 ………………………… 11    12 ……………………………… 27    28 ……………………………………… 28+N-1
 *
 * This self-contained format allows the file to be decrypted without any
 * additional database lookup for the IV or auth tag.
 *
 * Atomic write protocol
 * ─────────────────────
 * 1. Write [IV][AuthTag][Ciphertext] to a temporary `.tmp` file.
 * 2. Call fs.fsync() to flush to disk.
 * 3. Rename atomically to the final `.enc` filename.
 * This prevents a partially written file from being read as valid.
 *
 * Memory safety
 * ─────────────
 * Callers MUST zero the plaintext Buffer after encryption via:
 *   fileBuffer.fill(0);
 */
@Injectable()
export class BiometricStorageService implements OnModuleInit {
  private readonly logger = new Logger(BiometricStorageService.name);

  private readonly storagePath: string;
  private readonly keyBuffer: Buffer;

  constructor(private readonly configService: ConfigService) {
    this.storagePath = this.configService.get<string>(
      'biometrics.storagePath',
      'storage/biometrics',
    );

    const hexKey = this.configService.get<string>(
      'biometrics.encryptionKey',
      '',
    );
    this.keyBuffer = Buffer.from(hexKey, 'hex');
  }

  onModuleInit(): void {
    this.ensureStorageDirectory();
    this.logger.log(
      `BiometricStorageService ready. Storage: ${this.storagePath}`,
    );
  }

  // ── Encryption ──────────────────────────────────────────────────────────────

  /**
   * Encrypt a raw image buffer using AES-256-GCM and write it atomically to
   * `storage/biometrics/<studentId>_<uuidv7>.enc`.
   *
   * @param studentId    UUID of the student (used as filename prefix).
   * @param plaintext    Raw image bytes. Caller MUST zero this buffer after the call.
   * @returns            The absolute path to the newly written encrypted file.
   */
  async encryptAndSave(studentId: string, plaintext: Buffer): Promise<string> {
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.keyBuffer, iv);

    const ciphertext = Buffer.concat([
      cipher.update(plaintext),
      cipher.final(),
    ]);
    const authTag = cipher.getAuthTag(); // 16 bytes

    // Assemble the self-contained payload: [IV][AuthTag][Ciphertext]
    const payload = Buffer.concat([iv, authTag, ciphertext]);

    const filename = `${studentId}_${this.generateId()}.enc`;
    const targetPath = path.join(this.storagePath, filename);

    await this.writeAtomic(targetPath, payload);
    return targetPath;
  }

  // ── Decryption ──────────────────────────────────────────────────────────────

  /**
   * Read and decrypt an encrypted biometric image file.
   *
   * @param encryptedFilePath  Absolute path to the `.enc` file.
   * @returns                  Decrypted image bytes.
   * @throws {Error}           If the file is missing, too short, or the GCM
   *                           auth tag does not match (tampering detected).
   */
  async decryptFile(encryptedFilePath: string): Promise<Buffer> {
    if (!fs.existsSync(encryptedFilePath)) {
      throw new Error(
        `BiometricStorageService: encrypted file not found: ${encryptedFilePath}`,
      );
    }

    const raw = fs.readFileSync(encryptedFilePath);

    if (raw.length < HEADER_LENGTH) {
      throw new Error(
        `BiometricStorageService: file too short to contain a valid header: ${encryptedFilePath}`,
      );
    }

    const iv = raw.subarray(0, IV_LENGTH);
    const authTag = raw.subarray(IV_LENGTH, HEADER_LENGTH);
    const ciphertext = raw.subarray(HEADER_LENGTH);

    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      this.keyBuffer,
      iv,
    );
    decipher.setAuthTag(authTag);

    try {
      return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    } catch {
      throw new Error(
        `BiometricStorageService: GCM authentication failed for ${encryptedFilePath}. ` +
          `The file may have been tampered with or the encryption key has changed.`,
      );
    }
  }

  // ── Deletion ─────────────────────────────────────────────────────────────────

  /**
   * Delete an encrypted biometric image file from disk.
   * Safe to call if the file does not exist (no-op with a warning log).
   *
   * @param encryptedFilePath  Absolute path to the `.enc` file to delete.
   */
  async deleteFile(encryptedFilePath: string): Promise<void> {
    if (!encryptedFilePath) return;
    try {
      fs.unlinkSync(encryptedFilePath);
      this.logger.log(`Deleted biometric file: ${encryptedFilePath}`);
    } catch (err) {
      // If the file is already gone, do not throw — the goal state is achieved.
      const code = (err as NodeJS.ErrnoException).code;
      if (code !== 'ENOENT') {
        this.logger.warn(
          `Failed to delete biometric file ${encryptedFilePath}: ${(err as Error).message}`,
        );
      }
    }
  }

  // ── Private helpers ──────────────────────────────────────────────────────────

  private ensureStorageDirectory(): void {
    if (!fs.existsSync(this.storagePath)) {
      fs.mkdirSync(this.storagePath, { recursive: true, mode: 0o700 });
      this.logger.log(`Created biometric storage directory: ${this.storagePath}`);
    }
  }

  /**
   * Write a buffer to disk atomically via a .tmp file and rename.
   * Calls fsync before rename to guarantee durability.
   */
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

    // Set restrictive permissions — advisory on POSIX, no-op on Windows.
    try {
      fs.chmodSync(targetPath, 0o600);
    } catch {
      // Non-POSIX systems (Windows dev env): safe to ignore.
    }
  }

  /**
   * Generate a URL-safe unique identifier for encrypted filenames.
   * Uses crypto.randomUUID() which is available since Node.js 14.17.
   */
  private generateId(): string {
    return crypto.randomUUID().replace(/-/g, '');
  }
}
