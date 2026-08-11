import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

/**
 * AdminResetPasswordDto — validated request body for POST /users/:id/reset-password (Admin).
 *
 * If newPassword is omitted, the service auto-generates a temporary password
 * and returns it in the response. If provided, it is hashed and stored,
 * and the response does NOT echo it back.
 */
export class AdminResetPasswordDto {
  @ApiPropertyOptional({
    example: 'NewP@ss2025!',
    description:
      'Optional new password. If omitted, the server auto-generates a temporary password (returned in response). If provided, it is hashed and stored without being echoed back.',
  })
  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  newPassword?: string;
}
