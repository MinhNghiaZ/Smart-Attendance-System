import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';

/**
 * UpdateUserStatusDto — validated request body for PATCH /users/:id/status (Admin).
 *
 * Used to activate or deactivate a user account.
 * When isActive === false, the service must revoke the user's Redis RT session.
 */
export class UpdateUserStatusDto {
  @ApiProperty({
    example: false,
    description: 'Set to false to deactivate, true to reactivate',
  })
  @IsBoolean()
  isActive!: boolean;

  @ApiPropertyOptional({
    example: 'Violation of attendance policy',
    description: 'Optional reason for status change (audit trail)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
