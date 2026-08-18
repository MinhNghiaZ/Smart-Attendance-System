import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  MinLength,
} from 'class-validator';

/**
 * UpdateUserDto — validated request body for PATCH /users/:id (Admin).
 *
 * All fields are optional (partial update pattern).
 * Username and roleName are intentionally excluded — changing a username or role
 * requires dedicated flows (role change must also invalidate the user's RT).
 */
export class UpdateUserDto {
  @ApiPropertyOptional({
    example: 'new.email@university.edu.vn',
    description: 'Updated email address',
  })
  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  email?: string;

  @ApiPropertyOptional({
    example: 'Nguyễn Văn B',
    description: 'Updated full display name',
  })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  fullName?: string;

  @ApiPropertyOptional({
    example: 'https://cdn.example.com/avatars/user.jpg',
    description: 'Avatar URL (must be a valid URL)',
  })
  @IsOptional()
  @IsUrl()
  @MaxLength(255)
  avatarUrl?: string;

  @ApiPropertyOptional({
    example: 'Information Technology',
    description: 'Department (relevant for lecturer users only)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  department?: string;
}
