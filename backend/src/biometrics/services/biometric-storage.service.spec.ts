import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { BiometricStorageService } from './biometric-storage.service';

/**
 * Unit tests for BiometricStorageService.
 *
 * Verified properties:
 *  1. Encrypted file layout: [12B IV][16B AuthTag][Ciphertext]
 *  2. Decrypt-and-verify round-trip: decrypted === original plaintext
 *  3. Atomic write: target file present, no .tmp orphan
 *  4. GCM auth tag tampering detection: throws on modified ciphertext
 *  5. deleteFile: removes file, safe on ENOENT
 */

const TEST_KEY = crypto.randomBytes(32).toString('hex'); // 64-char hex

function makeConfigService(storagePath: string): ConfigService {
  const map: Record<string, string> = {
    'biometrics.encryptionKey': TEST_KEY,
    'biometrics.storagePath': storagePath,
  };
  return {
    get: <T>(key: string, def?: T): T => (map[key] ?? def) as T,
  } as unknown as ConfigService;
}

function makeSut(storagePath: string): BiometricStorageService {
  const svc = new BiometricStorageService(makeConfigService(storagePath));
  svc.onModuleInit();
  return svc;
}

describe('BiometricStorageService', () => {
  let storagePath: string;
  let sut: BiometricStorageService;

  beforeEach(() => {
    storagePath = fs.mkdtempSync(path.join(os.tmpdir(), 'bio-storage-test-'));
    sut = makeSut(storagePath);
  });

  afterEach(() => {
    fs.rmSync(storagePath, { recursive: true, force: true });
  });

  // ── 1. File layout ───────────────────────────────────────────────────────────

  it('should write an encrypted file with [IV][AuthTag][Ciphertext] layout', async () => {
    const plaintext = Buffer.from('test-image-bytes-for-layout-check');
    const filePath = await sut.encryptAndSave('student-uuid', plaintext);

    const raw = fs.readFileSync(filePath);
    // Must be at least IV(12) + AuthTag(16) + 1 byte of ciphertext
    expect(raw.length).toBeGreaterThan(28);

    // IV is bytes 0..11, tag is bytes 12..27, ciphertext starts at 28
    const iv = raw.subarray(0, 12);
    const tag = raw.subarray(12, 28);
    expect(iv.length).toBe(12);
    expect(tag.length).toBe(16);
    // Ciphertext length must match original plaintext length (GCM is stream mode)
    expect(raw.length - 28).toBe(plaintext.length);
  });

  // ── 2. Round-trip ────────────────────────────────────────────────────────────

  it('should decrypt an encrypted file and recover the original plaintext', async () => {
    const original = Buffer.from('Hello, biometric storage round-trip test!');
    const filePath = await sut.encryptAndSave('student-abc', original);

    const recovered = await sut.decryptFile(filePath);
    expect(recovered).toEqual(original);
  });

  it('should produce different ciphertexts on each encryption (unique IVs)', async () => {
    const plaintext = Buffer.from('same plaintext');
    const path1 = await sut.encryptAndSave('s1', plaintext);
    const path2 = await sut.encryptAndSave('s2', plaintext);

    const raw1 = fs.readFileSync(path1);
    const raw2 = fs.readFileSync(path2);
    // Files should differ (different IVs → different ciphertexts)
    expect(raw1.equals(raw2)).toBe(false);
  });

  // ── 3. Atomic write ──────────────────────────────────────────────────────────

  it('should not leave a .tmp file after successful write', async () => {
    const plaintext = Buffer.from('atomic write test');
    const filePath = await sut.encryptAndSave('student-atomic', plaintext);
    expect(fs.existsSync(filePath)).toBe(true);
    expect(fs.existsSync(filePath + '.tmp')).toBe(false);
  });

  // ── 4. Tampering detection ────────────────────────────────────────────────────

  it('should throw when ciphertext bytes are tampered with', async () => {
    const plaintext = Buffer.from('tamper-detection test payload');
    const filePath = await sut.encryptAndSave('student-tamper', plaintext);

    const raw = fs.readFileSync(filePath);
    // Flip a byte in the ciphertext section
    raw[30] ^= 0xff;
    fs.writeFileSync(filePath, raw);

    await expect(sut.decryptFile(filePath)).rejects.toThrow(
      /GCM authentication failed/,
    );
  });

  // ── 5. Deletion ──────────────────────────────────────────────────────────────

  it('should delete an existing encrypted file', async () => {
    const plaintext = Buffer.from('to be deleted');
    const filePath = await sut.encryptAndSave('student-del', plaintext);
    expect(fs.existsSync(filePath)).toBe(true);

    await sut.deleteFile(filePath);
    expect(fs.existsSync(filePath)).toBe(false);
  });

  it('should not throw when deleting a non-existent file', async () => {
    await expect(
      sut.deleteFile(path.join(storagePath, 'does-not-exist.enc')),
    ).resolves.not.toThrow();
  });

  it('should not throw when deleteFile is called with an empty string', async () => {
    await expect(sut.deleteFile('')).resolves.not.toThrow();
  });
});
