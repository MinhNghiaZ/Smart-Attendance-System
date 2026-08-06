import {
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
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
}
