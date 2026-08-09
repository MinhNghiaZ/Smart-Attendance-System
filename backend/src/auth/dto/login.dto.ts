import { IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

/**
 * LoginDto — validated input for POST /auth/login.
 * Authentication is by username/password per the seeded schema.
 * There is no email field.
 */
export class LoginDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  username: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  password: string;

  /**
   * If true, refresh token TTL could be extended in the future.
   * Currently accepted but not used — prevents 400 from forbidNonWhitelisted.
   */
  @IsBoolean()
  @IsOptional()
  rememberMe?: boolean;
}
