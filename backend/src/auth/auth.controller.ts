import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { Public } from './decorators/public.decorator';
import { Roles } from './decorators/roles.decorator';
import { ChangePasswordDto } from './dto/change-password.dto';
import { CurrentUserResponseDto } from './dto/current-user-response.dto';
import { LoginDto } from './dto/login.dto';
import { GoogleLoginDto } from './dto/google-login.dto';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  /**
   * POST /auth/google
   * Public — accepts a Google access token.
   */
  @Public()
  @Throttle({
    default: {
      limit: parseInt(process.env.THROTTLE_LOGIN_LIMIT ?? '5', 10),
      ttl: 60_000,
    },
  })
  @Post('google')
  @HttpCode(HttpStatus.OK)
  async googleLogin(
    @Req() req: Request,
    @Body() dto: GoogleLoginDto,
    @Res({ passthrough: false }) res: Response,
  ): Promise<void> {
    const ip = req?.ip ?? req?.socket?.remoteAddress ?? '0.0.0.0';
    const ua = (req?.headers?.['user-agent'] as string) ?? 'Unknown Device';
    await this.authService.googleLogin(dto, res, ip, ua);
  }

  /**
   * POST /auth/login
   * Public — no token required. Credentials are in the request body.
   * Throttle override: 5 requests / 60 s per IP (stricter than global 100/60 s).
   * This compensates for the deliberate 'Account is inactive' distinct error message (OD-3).
   */
  @ApiOperation({
    summary: 'Authenticate user with username and password',
    description:
      'Validates credentials and returns JWT access token in response body as well as setting HttpOnly cookie.',
  })
  @ApiResponse({
    status: 200,
    description: 'Login successful, returns JWT access token',
  })
  @ApiResponse({
    status: 401,
    description: 'Invalid username or password / Account inactive',
  })
  @Public()
  @Throttle({
    default: {
      limit: parseInt(process.env.THROTTLE_LOGIN_LIMIT ?? '5', 10),
      ttl: 60_000,
    },
  })
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: false }) res: Response,
    @Req() req?: Request,
  ): Promise<void> {
    const ip = req?.ip ?? req?.socket?.remoteAddress ?? '0.0.0.0';
    const ua = (req?.headers?.['user-agent'] as string) ?? 'Unknown Device';
    await this.authService.login(dto, res, ip, ua);
  }

  /**
   * POST /auth/logout
   * Requires a valid Access Token in the access_token cookie.
   * All roles are permitted — any authenticated user can log out.
   */
  @Roles('admin', 'lecturer', 'student')
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(
    @Req() req: Request,
    @Res({ passthrough: false }) res: Response,
  ): Promise<void> {
    // req.user is guaranteed non-null here — JwtAuthGuard populates it before RolesGuard runs.
    const user = req.user!;
    const ip = req?.ip ?? req?.socket?.remoteAddress ?? '0.0.0.0';
    const ua = (req?.headers?.['user-agent'] as string) ?? 'Unknown Device';
    await this.authService.logout(user.jti, user.exp, user.sub, res, ip, ua);
  }

  /**
   * POST /auth/refresh
   * Public — the Access Token may be expired; the Refresh Token cookie is the credential.
   * JwtAuthGuard must NOT run token validation on this endpoint.
   */
  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: false }) res: Response,
  ): Promise<void> {
    const refreshToken: string = req.cookies['refresh_token'] ?? '';
    await this.authService.refresh(refreshToken, res);
  }

  /**
   * GET /auth/me
   * Requires a valid Access Token. Any authenticated role is permitted.
   * Returns the current user's public profile (no password, no tokens).
   */
  @Roles('admin', 'lecturer', 'student')
  @Get('me')
  async me(@Req() req: Request): Promise<CurrentUserResponseDto> {
    return this.authService.getMe(req.user!.sub);
  }

  /**
   * POST /auth/change-password
   * Requires a valid Access Token. Any authenticated role is permitted.
   * Updates the authenticated user's password.
   */
  @Roles('admin', 'lecturer', 'student')
  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  async changePassword(
    @Req() req: Request,
    @Body() dto: ChangePasswordDto,
  ): Promise<{ message: string }> {
    const ip = req?.ip ?? req?.socket?.remoteAddress ?? '0.0.0.0';
    const ua = (req?.headers?.['user-agent'] as string) ?? 'Unknown Device';
    return this.authService.changePassword(req.user!.sub, dto, ip, ua);
  }
}
