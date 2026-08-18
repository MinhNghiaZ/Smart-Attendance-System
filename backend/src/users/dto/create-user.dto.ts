import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

/**
 * CreateUserDto — validated request body for POST /users (Admin).
 *
 * Rules:
 *  - username: 3–50 chars, alphanumeric + _ . - only
 *  - email: RFC5322 compliant
 *  - fullName: 2–255 chars
 *  - roleName: strict enum
 *  - password: optional. If omitted the server auto-generates a temporary password
 *      and sets mustChangePassword = true.
 *  - department: optional string, relevant only when roleName === 'lecturer'.
 */
export class CreateUserDto {
  @ApiProperty({
    example: 'stu_2311005',
    description: 'Unique login username (3-50 chars, alphanumeric + _ . -)',
  })
  @IsString()
  @MinLength(3)
  @MaxLength(50)
  @Matches(/^[a-zA-Z0-9_.\-]+$/, {
    message:
      'username may only contain letters, numbers, underscores, dots, or hyphens',
  })
  username!: string;

  @ApiProperty({
    example: 'nguyen.van.a@university.edu.vn',
    description: 'Valid email address',
  })
  @IsEmail()
  @MaxLength(255)
  email!: string;

  @ApiProperty({
    example: 'Nguyễn Văn A',
    description: 'Full display name (2-255 chars)',
  })
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  fullName!: string;

  @ApiProperty({
    enum: ['admin', 'lecturer', 'student'],
    example: 'student',
    description: 'Role to assign',
  })
  @IsEnum(['admin', 'lecturer', 'student'])
  roleName!: 'admin' | 'lecturer' | 'student';

  @ApiPropertyOptional({
    example: 'P@ssw0rd!',
    description:
      'Optional password. If omitted, server auto-generates a temporary password and sets mustChangePassword=true.',
  })
  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password?: string;

  @ApiPropertyOptional({
    example: 'Computer Science',
    description: 'Lecturer department (optional)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  department?: string;
}
