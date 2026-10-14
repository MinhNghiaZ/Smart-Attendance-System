import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { createHash, randomUUID } from 'crypto';
import type { Response } from 'express';
import type { StringValue } from 'ms';
import { PrismaService } from '../database/prisma.service';
import { RedisService } from '../redis/redis.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { CurrentUserResponseDto } from './dto/current-user-response.dto';
import { LoginDto } from './dto/login.dto';
import type { JwtPayload } from './types/jwt-payload.interface';
import { GoogleLoginDto } from './dto/google-login.dto';
import axios from 'axios';
@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly redisService: RedisService,
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  // ─── Private Helpers ──────────────────────────────────────────────────────

  /**
   * Generate a signed Access Token and Refresh Token pair.
   * Each token has its own independent jti.
   */
  private async generateTokens(
    userId: string,
    roleName: string,
  ): Promise<{
    accessToken: string;
    refreshToken: string;
    atExp: number;
    rtExp: number;
  }> {
    const atJti = randomUUID();
    const rtJti = randomUUID();
    const now = Math.floor(Date.now() / 1000);

    const atExpiresIn = this.configService.get<string>(
      'jwt.accessExpiresIn',
      '15m',
    ) as StringValue;
    const rtExpiresIn = this.configService.get<string>(
      'jwt.refreshExpiresIn',
      '7d',
    ) as StringValue;

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(
        {
          sub: userId,
          role: roleName as JwtPayload['role'],
          jti: atJti,
        } satisfies Omit<JwtPayload, 'iat' | 'exp'>,
        {
          secret: this.configService.get<string>('jwt.secret'),
          expiresIn: atExpiresIn,
        },
      ),
      this.jwtService.signAsync(
        { sub: userId, jti: rtJti },
        {
          secret: this.configService.get<string>('jwt.refreshSecret'),
          expiresIn: rtExpiresIn,
        },
      ),
    ]);

    // Compute expiry timestamps for cookie maxAge without re-decoding tokens.
    const AT_TTL_S = 15 * 60;
    const RT_TTL_S = 7 * 24 * 60 * 60;
    return {
      accessToken,
      refreshToken,
      atExp: now + AT_TTL_S,
      rtExp: now + RT_TTL_S,
    };
  }

  /**
   * Set both auth cookies on the response.
   * - access_token  — path /, 15 min
   * - refresh_token — path /auth/refresh only, 7 days
   *
   * The `Secure` flag is set only when NODE_ENV === 'production'. This means:
   * - In development (HTTP on localhost) the flag is omitted so browsers accept the cookie.
   * - In production the flag is mandatory: ensure your reverse proxy (nginx, ALB, Caddy)
   *   sends `X-Forwarded-Proto: https` and that NODE_ENV is set to 'production' in the
   *   container / process environment. Without the Secure flag the cookie is transmitted
   *   over plain HTTP and can be stolen by a network observer.
   *
   * PRODUCTION NOTE: SameSite=Strict blocks cross-origin form-submissions but does NOT
   * protect against subdomain takeover attacks. Ensure the cookie Domain attribute is
   * not set (defaults to the exact origin hostname) when deploying across subdomains.
   */
  private setAuthCookies(
    res: Response,
    accessToken: string,
    refreshToken: string,
    rememberMe: boolean = false,
  ): void {
    const isProduction =
      this.configService.get<string>('NODE_ENV') === 'production';
    const cookieBase = {
      httpOnly: true,
      secure: isProduction,
      sameSite: 'lax' as const, // 'lax' cho phép cookie được gửi khi chuyển trang trên trình duyệt điện thoại
    };

    // Access token is always short-lived
    res.cookie('access_token', accessToken, {
      ...cookieBase,
      maxAge: 15 * 60 * 1000,
      path: '/',
    });

    // Refresh token is persistent if rememberMe is true, else it's a session cookie
    const refreshTokenOptions: any = {
      ...cookieBase,
      path: '/',
    };

    if (rememberMe) {
      refreshTokenOptions.maxAge = 7 * 24 * 60 * 60 * 1000;
    }

    res.cookie('refresh_token', refreshToken, refreshTokenOptions);
  }

  /**
   * Compute SHA-256(refreshToken) and store in Redis under `rt_fingerprint:<userId>`.
   * Using userId as the key enforces a single active session per user (see OD-4).
   *
   * FAIL-CLOSED: if the Redis write fails, the error propagates to the caller.
   * Per OD-1 (Recommendation A), login must fail if Redis is unavailable.
   */
  private async storeRefreshFingerprint(
    userId: string,
    refreshToken: string,
    ttlSeconds: number,
  ): Promise<void> {
    const fingerprint = createHash('sha256').update(refreshToken).digest('hex');
    await this.redisService.set(
      `rt_fingerprint:${userId}`,
      fingerprint,
      ttlSeconds,
    );
  }

  /**
   * Helper to finish login process: generates tokens, sets cookies, and sends response.
   */
  private async completeLogin(
    user: any,
    res: Response,
    rememberMe: boolean = false,
    ipAddress?: string,
    userAgent?: string,
    loginMethod: 'PASSWORD' | 'GOOGLE' = 'PASSWORD',
  ): Promise<void> {
    // 4. Generate tokens.
    const { accessToken, refreshToken } = await this.generateTokens(
      user.userId,
      user.role.roleName,
    );

    // 5. Store RT fingerprint in Redis (fail-closed per OD-1 Option A).
    try {
      await this.storeRefreshFingerprint(
        user.userId,
        refreshToken,
        7 * 24 * 60 * 60,
      );
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(
        `Redis unavailable during login for user ${user.userId}: ${message}`,
      );
      throw new ServiceUnavailableException(
        'Authentication service temporarily unavailable. Please try again.',
      );
    }

    // 6. Set cookies.
    this.setAuthCookies(res, accessToken, refreshToken, rememberMe);

    // 7. Check if student has registered face data
    let hasRegisteredFace = false;
    if (user.role.roleName === 'student') {
      const result: any[] = await this.prisma.$queryRaw`
        SELECT (face_embedding IS NOT NULL) as has_face_data
        FROM student_profile
        WHERE student_id = ${user.userId}::uuid
      `;
      if (result.length > 0) {
        hasRegisteredFace = result[0].has_face_data;
      }
    }

    // 7b. Write audit log for successful login
    await this.prisma.auditLog
      ?.create({
        data: {
          actorId: user.userId,
          actionType: 'AUTH_LOGIN',
          status: 'success',
          payloadDetails: {
            ip: ipAddress ?? '0.0.0.0',
            userAgent: userAgent ?? 'Unknown Device',
            loginMethod,
            role: user.role.roleName,
          },
        },
      })
      ?.catch((e: unknown) => {
        this.logger.warn(
          `Failed to write AUTH_LOGIN audit log: ${e instanceof Error ? e.message : String(e)}`,
        );
      });

    // 8. Respond — token strings are stored exclusively in HttpOnly, SameSite cookies (OD-1).
    res.json({
      message: 'Login successful',
      userId: user.userId,
      role: user.role.roleName,
      hasRegisteredFace,
    });
  }

  // ─── Public Methods ───────────────────────────────────────────────────────

  async login(
    dto: LoginDto,
    res: Response,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<void> {
    // 1. Fetch user — same generic error for not-found and wrong-password (enumeration prevention).
    const user = await this.prisma.user.findUnique({
      where: { username: dto.username },
      include: { role: true },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // 2. Inactive check.
    // Architectural decision (OD-3): distinct message to improve IT support UX on an
    // institutional intranet. Rate limiting provides an enumeration compensating control.
    if (!user.isActive) {
      await this.prisma.auditLog
        ?.create({
          data: {
            actorId: user.userId,
            actionType: 'AUTH_LOGIN',
            status: 'failed',
            failureReason: 'ACCOUNT_INACTIVE',
            payloadDetails: {
              ip: ipAddress ?? '0.0.0.0',
              userAgent: userAgent ?? 'Unknown Device',
              loginMethod: 'PASSWORD',
            },
          },
        })
        ?.catch(() => {});
      throw new UnauthorizedException('Account is inactive');
    }

    // 3. Password comparison.
    const passwordValid = await bcrypt.compare(dto.password, user.password);
    if (!passwordValid) {
      await this.prisma.auditLog
        ?.create({
          data: {
            actorId: user.userId,
            actionType: 'AUTH_LOGIN',
            status: 'failed',
            failureReason: 'INVALID_PASSWORD',
            payloadDetails: {
              ip: ipAddress ?? '0.0.0.0',
              userAgent: userAgent ?? 'Unknown Device',
              loginMethod: 'PASSWORD',
            },
          },
        })
        ?.catch(() => {});
      throw new UnauthorizedException('Invalid credentials');
    }

    await this.completeLogin(
      user,
      res,
      dto.rememberMe,
      ipAddress,
      userAgent,
      'PASSWORD',
    );
  }

  async googleLogin(
    dto: GoogleLoginDto,
    res: Response,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<void> {
    let email: string;
    let picture: string | undefined;

    try {
      const { data } = await axios.get(
        'https://www.googleapis.com/oauth2/v3/userinfo',
        {
          headers: { Authorization: `Bearer ${dto.token}` },
        },
      );
      email = data.email;
      picture = data.picture;
    } catch (error) {
      this.logger.error('Google token verification failed', error);
      throw new UnauthorizedException('Xác thực Google thất bại');
    }

    if (!email) {
      throw new UnauthorizedException('Không thể lấy email từ Google');
    }

    let user = await this.prisma.user.findUnique({
      where: { email },
      include: { role: true },
    });

    if (!user) {
      throw new UnauthorizedException(
        'Email chưa được đăng ký trong hệ thống!',
      );
    }

    if (!user.isActive) {
      throw new UnauthorizedException('Account is inactive');
    }

    // Ưu tiên cập nhật avatar từ Google nếu người dùng chưa có
    if (picture && !user.avatarUrl) {
      user = await this.prisma.user.update({
        where: { userId: user.userId },
        data: { avatarUrl: picture },
        include: { role: true },
      });
    }

    await this.completeLogin(user, res, true, ipAddress, userAgent, 'GOOGLE');
  }

  async logout(
    jti: string,
    exp: number,
    userId: string,
    res: Response,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<void> {
    // 1. Blacklist the AT by its jti for its remaining lifetime.
    const ttl = Math.max(0, exp - Math.floor(Date.now() / 1000));
    if (ttl > 0) {
      await this.redisService.set(`blacklist:${jti}`, '1', ttl);
    }

    // 2. Delete RT fingerprint — invalidates the refresh token server-side.
    await this.redisService.del(`rt_fingerprint:${userId}`);

    await this.prisma.auditLog
      ?.create({
        data: {
          actorId: userId,
          actionType: 'AUTH_LOGOUT',
          status: 'success',
          payloadDetails: {
            ip: ipAddress ?? '0.0.0.0',
            userAgent: userAgent ?? 'Unknown Device',
          },
        },
      })
      ?.catch(() => {});

    // 3. Clear both cookies.
    res.clearCookie('access_token', { path: '/' });
    res.clearCookie('refresh_token', { path: '/' });

    res.json({ message: 'Logged out successfully' });
  }

  async refresh(refreshToken: string, res: Response): Promise<void> {
    if (!refreshToken) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    // 1. Verify RT signature.
    let rtPayload: { sub: string; jti: string };
    try {
      rtPayload = await this.jwtService.verifyAsync<{
        sub: string;
        jti: string;
      }>(refreshToken, {
        secret: this.configService.get<string>('jwt.refreshSecret'),
      });
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const { sub: userId } = rtPayload;

    // 2. Compute incoming RT fingerprint.
    const incomingFingerprint = createHash('sha256')
      .update(refreshToken)
      .digest('hex');

    // 3. Fetch stored fingerprint from Redis.
    const storedFingerprint = await this.redisService.get(
      `rt_fingerprint:${userId}`,
    );

    // 4. Fingerprint match — detects replay and expired sessions.
    if (!storedFingerprint || storedFingerprint !== incomingFingerprint) {
      throw new UnauthorizedException(
        'Refresh token reuse detected or session expired',
      );
    }

    // 5. Verify user still exists and is active.
    const user = await this.prisma.user.findUnique({
      where: { userId },
      include: { role: true },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    // 6. Generate new token pair (rotation).
    const { accessToken: newAt, refreshToken: newRt } =
      await this.generateTokens(user.userId, user.role.roleName);

    // 7. Overwrite fingerprint with new RT.
    await this.storeRefreshFingerprint(user.userId, newRt, 7 * 24 * 60 * 60);

    // 8. Set new cookies.
    this.setAuthCookies(res, newAt, newRt);

    res.json({ message: 'Token refreshed' });
  }

  /**
   * GET /auth/me — return the currently authenticated user's public profile.
   * The userId comes from the verified JWT payload (set by JwtAuthGuard).
   * This endpoint never exposes password, tokens, or internal join columns.
   */
  async getMe(userId: string): Promise<CurrentUserResponseDto> {
    const user = await this.prisma.user.findUnique({
      where: { userId },
      select: {
        userId: true,
        username: true,
        fullName: true,
        email: true,
        avatarUrl: true,
        isActive: true,
        createdAt: true,
        role: { select: { roleName: true } },
      },
    });

    if (!user) {
      // Should never happen — JWT was valid and user existed at login.
      // If it does, the token is stale (user deleted after issuing).
      throw new UnauthorizedException('User not found');
    }

    let hasRegisteredFace = false;
    if (user.role.roleName === 'student') {
      const result: any[] = await this.prisma.$queryRaw`
        SELECT (face_embedding IS NOT NULL) as has_face_data
        FROM student_profile
        WHERE student_id = ${userId}::uuid
      `;
      if (result.length > 0) {
        hasRegisteredFace = result[0].has_face_data;
      }
    }

    return {
      userId: user.userId,
      username: user.username,
      fullName: user.fullName,
      email: user.email,
      role: user.role.roleName,
      avatarUrl: user.avatarUrl ?? null,
      isActive: user.isActive,
      createdAt: user.createdAt ?? null,
      hasRegisteredFace,
      hasFaceRegistered: hasRegisteredFace,
    };
  }

  /**
   * POST /auth/change-password — self-service password update for logged-in users.
   */
  async changePassword(
    userId: string,
    dto: ChangePasswordDto,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<{ message: string }> {
    const user = await this.prisma.user.findUnique({
      where: { userId },
      select: { userId: true, password: true, isActive: true },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('User not found or inactive');
    }

    const isMatch = await bcrypt.compare(dto.currentPassword, user.password);
    if (!isMatch) {
      throw new BadRequestException('Current password is incorrect');
    }

    const hashedPassword = await bcrypt.hash(dto.newPassword, 10);

    await this.prisma.user.update({
      where: { userId },
      data: {
        password: hashedPassword,
        passwordChangedAt: new Date(),
        mustChangePassword: false,
      },
    });

    await this.prisma.auditLog
      ?.create({
        data: {
          actorId: userId,
          actionType: 'PASSWORD_CHANGE',
          status: 'success',
          payloadDetails: {
            ip: ipAddress ?? '0.0.0.0',
            userAgent: userAgent ?? 'Unknown Device',
          },
        },
      })
      ?.catch(() => {});

    return { message: 'Password changed successfully' };
  }
}
