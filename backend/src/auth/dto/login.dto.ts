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
 * Authentication is by username/password per the seeded schema.
 * There is no email field.
 */
export class LoginDto {
  @ApiProperty({
    example: 'stu_2211001',
    description:
      'Username (e.g. stu_2211001 for Student, admin for Admin, lec_nguyen for Lecturer)',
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
}
