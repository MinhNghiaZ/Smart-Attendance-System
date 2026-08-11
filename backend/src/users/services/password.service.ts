import { Injectable } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { randomBytes, randomInt } from 'crypto';

/** bcrypt cost factor — must match seed.ts and AuthService. */
const BCRYPT_ROUNDS = 10;

/** Temporary password length. */
const TEMP_PASSWORD_LENGTH = 12;

/** Character sets that satisfy the password policy. */
const UPPERCASE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const LOWERCASE = 'abcdefghijklmnopqrstuvwxyz';
const DIGITS    = '0123456789';
const SPECIALS  = '!@#$%^&*';
const ALL_CHARS = UPPERCASE + LOWERCASE + DIGITS + SPECIALS;

/**
 * PasswordService — centralised helper for password generation and hashing.
 *
 * Responsibilities:
 *  - Generate cryptographically secure temporary passwords meeting the policy.
 *  - Hash plaintext passwords using bcrypt at the project-standard cost factor (10).
 *
 * This service is injected into UsersService and StudentAccountsService so that
 * the hashing algorithm and cost factor are never duplicated.
 */
@Injectable()
export class PasswordService {
  /**
   * Generate a cryptographically secure 12-character temporary password.
   *
   * Policy guarantees:
   *  - At least 1 uppercase letter
   *  - At least 1 lowercase letter
   *  - At least 1 digit
   *  - At least 1 special character (!@#$%^&*)
   *  - Remaining characters are randomly chosen from the full pool
   *
   * The four guaranteed characters are inserted at random positions via
   * Fisher-Yates shuffle to prevent predictable patterns.
   *
   * @returns Plaintext temporary password (NOT hashed — caller must hash).
   */
  generateTemporaryPassword(): string {
    // Build a password array with one char from each required set.
    const chars: string[] = [
      this.randomChar(UPPERCASE),
      this.randomChar(LOWERCASE),
      this.randomChar(DIGITS),
      this.randomChar(SPECIALS),
    ];

    // Fill remaining positions from the full character pool.
    for (let i = chars.length; i < TEMP_PASSWORD_LENGTH; i++) {
      chars.push(this.randomChar(ALL_CHARS));
    }

    // Shuffle using Fisher-Yates with crypto-random indices.
    for (let i = chars.length - 1; i > 0; i--) {
      const j = randomInt(0, i + 1);
      [chars[i], chars[j]] = [chars[j], chars[i]];
    }

    return chars.join('');
  }

  /**
   * Hash a plaintext password using bcrypt at the project-standard cost factor.
   * Always await this method — it is CPU-bound and takes ~100 ms per call.
   *
   * @param plaintext  Raw password string to hash.
   * @returns          bcrypt hash string for storage in the `password` column.
   */
  async hashPassword(plaintext: string): Promise<string> {
    return bcrypt.hash(plaintext, BCRYPT_ROUNDS);
  }

  /**
   * Compare a plaintext candidate against a stored bcrypt hash.
   * Convenience wrapper used in future change-password flows.
   */
  async verifyPassword(plaintext: string, hash: string): Promise<boolean> {
    return bcrypt.compare(plaintext, hash);
  }

  // ── Private helpers ───────────────────────────────────────────────────────

  /** Return one random character from the given pool using crypto.randomBytes. */
  private randomChar(pool: string): string {
    // randomInt(0, pool.length) uses crypto.getRandomValues internally.
    return pool[randomInt(0, pool.length)];
  }
}
