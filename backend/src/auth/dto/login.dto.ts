import { ApiProperty } from '@nestjs/swagger';
import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { Transform } from 'class-transformer';

/**
 * LoginDto — validated input for POST /auth/login.
 * Authentication supports either username or email.
 */
export class LoginDto {
  @ApiProperty({
    example: 'stu_2211001',
    description:
      'Username or Email (e.g. stu_2211001, admin, or user@eiu.edu.vn)',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  @Transform(({ value }) =>
    typeof value === 'string' ? value.replace(/\0/g, '') : value,
  )
  username!: string;

  @ApiProperty({
    example: 'SeedPass@2025',
    description: 'Password for account',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  password!: string;

  /**
   * If true, refresh token TTL could be extended in the future.
   * Currently accepted but not used — prevents 400 from forbidNonWhitelisted.
   */
  @ApiProperty({
    example: false,
    required: false,
    description: 'Optional remember me flag',
  })
  @IsBoolean()
  @IsOptional()
  rememberMe?: boolean;

  @ApiProperty({
    example: 'vi',
    required: false,
    description: 'UI language locale (vi or en)',
  })
  @IsString()
  @IsOptional()
  locale?: 'vi' | 'en';
}
