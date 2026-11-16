export default () => ({
  port: parseInt(process.env.PORT ?? '3001', 10),
  database: {
    url: process.env.DATABASE_URL,
  },
  jwt: {
    secret: process.env.JWT_SECRET,
    refreshSecret: process.env.JWT_REFRESH_SECRET,
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN ?? '24h',
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN ?? '7d',
    rememberAccessExpiresIn:
      process.env.JWT_REMEMBER_ACCESS_EXPIRES_IN ?? '24h',
    rememberRefreshExpiresIn:
      process.env.JWT_REMEMBER_REFRESH_EXPIRES_IN ?? '180d',
    googleAccessExpiresIn: process.env.JWT_GOOGLE_ACCESS_EXPIRES_IN ?? '24h',
    googleRefreshExpiresIn: process.env.JWT_GOOGLE_REFRESH_EXPIRES_IN ?? '180d',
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
    apiKey: process.env.AI_SERVICE_API_KEY,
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
    storagePath: process.env.BIOMETRIC_STORAGE_PATH ?? 'storage/biometrics',
  },
  attendance: {
    /**
     * Root directory where encrypted attendance check-in images are stored.
     * Defaults to storage/attendance relative to the process CWD.
     */
    storagePath: process.env.ATTENDANCE_STORAGE_PATH ?? 'storage/attendance',
  },
  cron: {
    /**
     * Cron expression for the automatic class session generation job.
     * Runs daily at 02:00 AM Vietnam time (Asia/Ho_Chi_Minh).
     */
    sessionGenerationSchedule:
      process.env.CRON_SESSION_GENERATION_SCHEDULE ?? '0 2 * * *',
    /**
     * Cron expression for the attendance image cleanup job.
     * Runs weekly on Sunday at 03:00 AM Vietnam time.
     */
    imageCleanupSchedule:
      process.env.CRON_IMAGE_CLEANUP_SCHEDULE ?? '0 3 * * 0',
    /**
     * Cron expression for the session status synchronization job.
     * Runs every 5 minutes.
     */
    statusUpdateSchedule:
      process.env.CRON_STATUS_UPDATE_SCHEDULE ?? '*/5 * * * *',
    /**
     * Number of days after a semester ends before attendance photos are deleted.
     * Default 0 = purge immediately when semesterEndDate < today and isActive = false.
     */
    imageRetentionGraceDays: parseInt(
      process.env.CRON_IMAGE_RETENTION_GRACE_DAYS ?? '0',
      10,
    ),
  },
  auth: {
    enable2FA: process.env.ENABLE_2FA ?? 'true',
    maxPasswordResetsPerDay: parseInt(
      process.env.MAX_PASSWORD_RESETS_PER_DAY ?? '5',
      10,
    ),
  },
  mail: {
    host: process.env.MAIL_HOST ?? 'smtp.gmail.com',
    port: parseInt(process.env.MAIL_PORT ?? '587', 10),
    user: process.env.MAIL_USER ?? '',
    pass: process.env.MAIL_PASS ?? '',
    from: process.env.MAIL_FROM ?? 'EIU Smart Attendance <no-reply@eiu.edu.vn>',
  },
  maskDetection: {
    registerThreshold: parseFloat(
      process.env.MASK_THRESHOLD_REGISTER ?? '0.80',
    ),
    checkInThreshold: parseFloat(process.env.MASK_THRESHOLD_CHECKIN ?? '0.70'),
  },
});
