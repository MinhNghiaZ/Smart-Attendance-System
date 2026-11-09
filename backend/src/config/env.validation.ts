import { plainToInstance } from 'class-transformer';
import {
  IsHexadecimal,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
  MinLength,
  validateSync,
} from 'class-validator';

class EnvironmentVariables {
  @IsString()
  DATABASE_URL: string;

  @IsNumber()
  @Min(1)
  @Max(65535)
  PORT: number;

  // Redis
  @IsString()
  REDIS_HOST: string;

  @IsNumber()
  @Min(1)
  @Max(65535)
  REDIS_PORT: number;

  @IsString()
  @IsOptional()
  REDIS_PASSWORD?: string;

  // JWT — separate secrets are required; minimum 32 characters each
  @IsString()
  @IsNotEmpty()
  @MinLength(32)
  JWT_SECRET: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(32)
  JWT_REFRESH_SECRET: string;

  @IsString()
  @IsNotEmpty()
  JWT_ACCESS_EXPIRES_IN: string;

  @IsString()
  @IsNotEmpty()
  JWT_REFRESH_EXPIRES_IN: string;

  // CORS
  @IsString()
  @IsNotEmpty()
  ALLOWED_ORIGIN: string;

  // AI Service
  @IsString()
  @IsNotEmpty()
  AI_SERVICE_URL: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(32)
  AI_SERVICE_API_KEY: string;

  @IsNumber()
  @Min(500)
  @Max(30000)
  @IsOptional()
  AI_SERVICE_TIMEOUT_MS?: number;

  // Biometrics — AES-256-GCM image encryption key
  // Must be a 64-character hex string (encodes exactly 32 bytes / 256 bits).
  // Generate: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  @IsString()
  @IsNotEmpty()
  @IsHexadecimal()
  @Length(64, 64)
  BIOMETRIC_ENCRYPTION_KEY: string;

  // Biometrics — passphrase for deterministic orthogonal matrix generation
  @IsString()
  @IsNotEmpty()
  @MinLength(32)
  EMBEDDING_TRANSFORM_SECRET: string;

  // Biometrics — optional override for encrypted file storage root directory
  @IsString()
  @IsOptional()
  BIOMETRIC_STORAGE_PATH?: string;

  // Attendance — optional override for encrypted check-in image storage root directory
  @IsString()
  @IsOptional()
  ATTENDANCE_STORAGE_PATH?: string;

  // Scheduled Jobs (Cron)
  @IsString()
  @IsOptional()
  CRON_SESSION_GENERATION_SCHEDULE?: string;

  @IsString()
  @IsOptional()
  CRON_IMAGE_CLEANUP_SCHEDULE?: string;

  @IsString()
  @IsOptional()
  CRON_STATUS_UPDATE_SCHEDULE?: string;

  @IsNumber()
  @Min(0)
  @Max(365)
  @IsOptional()
  CRON_IMAGE_RETENTION_GRACE_DAYS?: number;

  @IsNumber()
  @Min(0)
  @Max(1)
  @IsOptional()
  MASK_THRESHOLD_REGISTER?: number;

  @IsNumber()
  @Min(0)
  @Max(1)
  @IsOptional()
  MASK_THRESHOLD_CHECKIN?: number;

  // Auth settings
  @IsString()
  @IsOptional()
  ENABLE_2FA?: string;

  @IsNumber()
  @IsOptional()
  MAX_PASSWORD_RESETS_PER_DAY?: number;

  // Mail (SMTP)
  @IsString()
  @IsOptional()
  MAIL_HOST?: string;

  @IsNumber()
  @IsOptional()
  MAIL_PORT?: number;

  @IsString()
  @IsOptional()
  MAIL_USER?: string;

  @IsString()
  @IsOptional()
  MAIL_PASS?: string;

  @IsString()
  @IsOptional()
  MAIL_FROM?: string;
}

export function validateEnv(
  config: Record<string, unknown>,
): EnvironmentVariables {
  const validated = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });

  const errors = validateSync(validated, { skipMissingProperties: false });

  if (errors.length > 0) {
    throw new Error(
      `Environment validation failed at startup:\n${errors
        .map((e) => Object.values(e.constraints ?? {}).join(', '))
        .join('\n')}`,
    );
  }

  return validated;
}
