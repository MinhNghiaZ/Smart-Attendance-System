import {
  IsBase64,
  IsBoolean,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { CheckInMethod } from '../../generated/prisma/enums';
import type { AttendanceCheckInMethod } from '../types/attendance-job.types';

export class SubmitAttendanceDto {
  @IsUUID()
  sessionId!: string;

  @IsEnum(CheckInMethod)
  @IsOptional()
  checkInMethod?: AttendanceCheckInMethod;

  @IsString()
  @IsOptional()
  @MaxLength(255)
  note?: string;

  /**
   * Flag indicating student requested face re-registration after failed face match attempt(s).
   * Validated server-side against existing profile and failed session attempt.
   */
  @IsBoolean()
  @IsOptional()
  isReRegistration?: boolean;

  /**
   * Student GPS latitude (WGS-84).
   * Required when gpsValidationEnabled is true on the session.
   * The worker reads the session config and skips the GPS check if the
   * field is absent AND the toggle is disabled.
   */
  @IsNumber()
  @Min(-90)
  @Max(90)
  @IsOptional()
  gpsLat?: number;

  /**
   * Student GPS longitude (WGS-84).
   */
  @IsNumber()
  @Min(-180)
  @Max(180)
  @IsOptional()
  gpsLng?: number;

  /**
   * Base64-encoded face image (JPEG/PNG).
   * Frontend must crop to 1:1 via MediaPipe before encoding.
   * Required when faceValidationEnabled is true on the session.
   */
  @IsBase64()
  @IsOptional()
  imageBase64?: string;
}
