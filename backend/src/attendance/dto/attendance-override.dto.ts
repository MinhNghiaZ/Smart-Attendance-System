import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';

/**
 * SingleAttendanceOverrideDto — used for PATCH /attendance/:attendanceId.
 *
 * 'pending' status is explicitly rejected — manually setting a record back
 * to pending is not a supported operation and would violate audit integrity.
 */
export class SingleAttendanceOverrideDto {
  @ApiProperty({
    enum: ['present', 'late', 'absent', 'excused'],
    description:
      'New attendance status. Setting status back to "pending" is not permitted.',
  })
  @IsIn(['present', 'late', 'absent', 'excused'], {
    message:
      'Status must be one of: present, late, absent, excused. Setting back to pending is not permitted.',
  })
  status!: 'present' | 'late' | 'absent' | 'excused';

  @ApiProperty({
    example: 'Student submitted medical excuse certificate.',
    description: 'Mandatory reason for the manual override (audit log).',
    maxLength: 255,
  })
  @IsString()
  @IsNotEmpty({
    message: 'A reason for manual override is mandatory for auditability.',
  })
  @MaxLength(255)
  reason!: string;
}

/**
 * BatchOverrideItemDto — one item inside a batch override request.
 */
export class BatchOverrideItemDto extends SingleAttendanceOverrideDto {
  @ApiProperty({
    description:
      'The student UUID to override. Student must be enrolled in the session section.',
    example: '018f1234-0000-7000-8000-000000000001',
  })
  @IsUUID('all', { message: 'studentId must be a valid UUID.' })
  studentId!: string;
}

/**
 * BatchAttendanceOverrideDto — used for PATCH /attendance/sessions/:sessionId/records.
 */
export class BatchAttendanceOverrideDto {
  @ApiProperty({
    type: [BatchOverrideItemDto],
    description: 'Array of student override items. Min 1 item.',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => BatchOverrideItemDto)
  records!: BatchOverrideItemDto[];
}
