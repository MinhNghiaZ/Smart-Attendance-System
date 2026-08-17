export default () => ({
  port: parseInt(process.env.PORT ?? '3001', 10),
  database: {
    url: process.env.DATABASE_URL,
  },
  jwt: {
    secret: process.env.JWT_SECRET,
    refreshSecret: process.env.JWT_REFRESH_SECRET,
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN ?? '15m',
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN ?? '7d',
  },
  redis: {
    host: process.env.REDIS_HOST ?? 'localhost',
    port: parseInt(process.env.REDIS_PORT ?? '6379', 10),
    password: process.env.REDIS_PASSWORD,
  },
  cors: {
    allowedOrigin: process.env.ALLOWED_ORIGIN ?? 'http://localhost:3000',
  },
  throttle: {
    ttl: parseInt(process.env.THROTTLE_TTL_MS ?? '60000', 10),
    limit: parseInt(process.env.THROTTLE_LIMIT ?? '100', 10),
  },
  aiService: {
    baseUrl: process.env.AI_SERVICE_URL ?? 'http://localhost:8000',
    timeoutMs: parseInt(process.env.AI_SERVICE_TIMEOUT_MS ?? '5000', 10),
  },
  biometrics: {
    /**
     * AES-256-GCM encryption key for student reference images.
     * Must be a 64-character hex string (32 bytes / 256 bits).
     * Generate with: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
     */
    encryptionKey: process.env.BIOMETRIC_ENCRYPTION_KEY,
    /**
     * Passphrase used to deterministically generate the secret orthogonal
     * 512x512 matrix for embedding transformation. Minimum 32 characters.
     */
    transformSecret: process.env.EMBEDDING_TRANSFORM_SECRET,
    /**
     * Root directory where encrypted biometric image files and matrix_v1.bin
     * are stored. Defaults to storage/biometrics relative to the process CWD.
     */
    storagePath:
      process.env.BIOMETRIC_STORAGE_PATH ?? 'storage/biometrics',
  },
  attendance: {
    /**
     * Root directory where encrypted attendance check-in images are stored.
     * Defaults to storage/attendance relative to the process CWD.
     */
    storagePath:
      process.env.ATTENDANCE_STORAGE_PATH ?? 'storage/attendance',
  },
});
