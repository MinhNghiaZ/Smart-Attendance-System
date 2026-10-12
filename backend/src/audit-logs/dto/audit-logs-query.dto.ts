import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';

export class AuditLogsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number = 20;

  @IsOptional()
  @IsUUID()
  actorId?: string;

  @IsOptional()
  @IsIn(['all', 'admin', 'lecturer', 'student'])
  role?: 'all' | 'admin' | 'lecturer' | 'student';

  @IsOptional()
  @IsIn(['all', 'attendance', 'login', 'face', 'enrollment', 'system'])
  category?: 'all' | 'attendance' | 'login' | 'face' | 'enrollment' | 'system';

  @IsOptional()
  @IsIn(['all', 'SELF_CHECKIN', 'MANUAL', 'SYSTEM'])
  method?: 'all' | 'SELF_CHECKIN' | 'MANUAL' | 'SYSTEM';

  @IsOptional()
  @IsIn(['all', 'success', 'failed'])
  status?: 'all' | 'success' | 'failed';

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsString()
  from?: string;

  @IsOptional()
  @IsString()
  to?: string;
}
