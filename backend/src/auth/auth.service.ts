import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { createHash, randomUUID, timingSafeEqual, randomInt } from 'crypto';
import { MailService } from '../mail/mail.service';
import { Verify2faDto } from './dto/verify-2fa.dto';
import { Resend2faDto } from './dto/resend-2fa.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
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
    private readonly mailService: MailService,
  ) {}

  private maskEmail(email: string): string {
    const [local, domain] = email.split('@');
    if (!domain) return email;
    if (local.length <= 2) return `${local[0]}*@${domain}`;
    return `${local[0]}***${local[local.length - 1]}@${domain}`;
  }

  // ─── Private Helpers ──────────────────────────────────────────────────────

  /**
   * Generate a signed Access Token and Refresh Token pair.
   * Each token has its own independent jti.
   */
  private async generateTokens(
    userId: string,
    roleName: string,
    options?: {
      loginMethod?: 'PASSWORD' | 'GOOGLE';
      rememberMe?: boolean;
    },
  ): Promise<{
    accessToken: string;
    refreshToken: string;
    atExp: number;
    rtExp: number;
    atTtlSeconds: number;
    rtTtlSeconds: number;
  }> {
    const atJti = randomUUID();
    const rtJti = randomUUID();
    const now = Math.floor(Date.now() / 1000);
    const isGoogle = options?.loginMethod === 'GOOGLE';
    const rememberMe = isGoogle ? true : Boolean(options?.rememberMe);
    const isLongLived = rememberMe || isGoogle;

    const atExpiresIn = (
      isLongLived
        ? this.configService.get<string>(
            isGoogle
              ? 'jwt.googleAccessExpiresIn'
              : 'jwt.rememberAccessExpiresIn',
            '24h',
          )
        : this.configService.get<string>('jwt.accessExpiresIn', '15m')
    ) as StringValue;
    const rtExpiresIn = (
      isLongLived
        ? this.configService.get<string>(
            isGoogle
              ? 'jwt.googleRefreshExpiresIn'
              : 'jwt.rememberRefreshExpiresIn',
            '180d',
          )
        : this.configService.get<string>('jwt.refreshExpiresIn', '7d')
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
        {
          sub: userId,
          jti: rtJti,
          authMethod: isGoogle ? 'GOOGLE' : 'PASSWORD',
          rememberMe,
        },
        {
          secret: this.configService.get<string>('jwt.refreshSecret'),
          expiresIn: rtExpiresIn,
        },
      ),
    ]);

    const AT_TTL_S = isLongLived ? 24 * 60 * 60 : 15 * 60;
    const RT_TTL_S = isLongLived ? 180 * 24 * 60 * 60 : 7 * 24 * 60 * 60;
    return {
      accessToken,
      refreshToken,
      atExp: now + AT_TTL_S,
      rtExp: now + RT_TTL_S,
      atTtlSeconds: AT_TTL_S,
      rtTtlSeconds: RT_TTL_S,
    };
  }

  /**
   * Set both auth cookies on the response.
   * - Standard login: access_token (15m), refresh_token (7d session cookie)
   * - Long-lived login (rememberMe or Google): access_token (24h), refresh_token (180d persistent ~ 6 months)
   */
  private setAuthCookies(
    res: Response,
    accessToken: string,
    refreshToken: string,
    rememberMe: boolean = false,
    loginMethod: 'PASSWORD' | 'GOOGLE' = 'PASSWORD',
  ): void {
    const isProduction =
      this.configService.get<string>('NODE_ENV') === 'production';
    const isGoogle = loginMethod === 'GOOGLE';
    const isLongLived = rememberMe || isGoogle;
    const cookieBase = {
      httpOnly: true,
      secure: isProduction,
      sameSite: 'lax' as const, // 'lax' cho phép cookie được gửi khi chuyển trang trên trình duyệt điện thoại
    };

    const atMaxAgeMs = isLongLived ? 24 * 60 * 60 * 1000 : 15 * 60 * 1000;
    const rtMaxAgeMs = isLongLived
      ? 180 * 24 * 60 * 60 * 1000
      : 7 * 24 * 60 * 60 * 1000;

    res.cookie('access_token', accessToken, {
      ...cookieBase,
      maxAge: atMaxAgeMs,
      path: '/',
    });

    const refreshTokenOptions: any = {
      ...cookieBase,
      path: '/',
    };

    if (isLongLived) {
      refreshTokenOptions.maxAge = rtMaxAgeMs;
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
    const { accessToken, refreshToken, rtTtlSeconds } =
      await this.generateTokens(user.userId, user.role.roleName, {
        loginMethod,
        rememberMe,
      });

    // 5. Store RT fingerprint in Redis (fail-closed per OD-1 Option A).
    try {
      await this.storeRefreshFingerprint(
        user.userId,
        refreshToken,
        rtTtlSeconds,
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
    this.setAuthCookies(
      res,
      accessToken,
      refreshToken,
      rememberMe,
      loginMethod,
    );

    // 7. Check if student has registered face data
    let hasRegisteredFace: boolean | undefined = undefined;
    if (user.role.roleName === 'student') {
      const result: any[] = await this.prisma.$queryRaw`
        SELECT (face_embedding IS NOT NULL) as has_face_data
        FROM student_profile
        WHERE student_id = ${user.userId}::uuid
      `;
      hasRegisteredFace = result.length > 0 ? result[0].has_face_data : false;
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
      ...(user.role.roleName === 'student'
        ? { hasRegisteredFace: hasRegisteredFace ?? false }
        : {}),
    });
  }

  // ─── Public Methods ───────────────────────────────────────────────────────

  async login(
    dto: LoginDto,
    res: Response,
    ipAddress?: string,
    userAgent?: string,
    localeHeader?: string,
  ): Promise<void> {
    // 1. Fetch user by username or email — same generic error for not-found and wrong-password (enumeration prevention).
    const identifier = dto.username.trim();
    const user = await this.prisma.user.findFirst({
      where: {
        OR: [
          { username: identifier },
          { username: identifier.toLowerCase() },
          { email: identifier.toLowerCase() },
        ],
      },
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

    // 4. Two-Factor Authentication (2FA) Check
    // Global kill-switch (emergency: set AUTH_ENABLE_2FA=false để tắt 2FA toàn hệ thống)
    const globalKillSwitch =
      this.configService.get<string>('auth.enable2FA', 'true') === 'true';

    // Per-user opt-in: chỉ áp dụng cho privileged roles đã chủ động bật 2FA
    const isPrivilegedRole =
      user.role.roleName === 'admin' || user.role.roleName === 'lecturer';

    if (globalKillSwitch && isPrivilegedRole && user.isTwoFactorEnabled) {
      const tempToken = randomUUID();
      const otp = randomInt(100000, 999999).toString();
      const otpHash = createHash('sha256').update(otp).digest('hex');

      const locale: 'vi' | 'en' =
        dto.locale?.toLowerCase() === 'en' ||
        localeHeader?.toLowerCase()?.startsWith('en')
          ? 'en'
          : 'vi';

      await this.redisService.set(
        '2fa_session:' + tempToken,
        JSON.stringify({
          userId: user.userId,
          otpHash,
          attempts: 0,
          rememberMe: dto.rememberMe,
          ipAddress,
          userAgent,
          locale,
        }),
        180, // 3 minutes TTL
      );

      // Cooldown 120s de gioi han nut Gui lai ma
      await this.redisService.set('2fa_cooldown:' + tempToken, '1', 120);

      // Send OTP mail via BullMQ
      await this.mailService.queueOtpMail(
        user.email,
        user.fullName,
        otp,
        '2FA',
        3,
        locale,
      );

      res.json({
        requires2FA: true,
        tempToken,
        maskedEmail: this.maskEmail(user.email),
        expiresInSeconds: 180,
        cooldownSeconds: 120,
      });
      return;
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

  async verify2FA(
    dto: Verify2faDto,
    res: Response,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<void> {
    const sessionKey = '2fa_session:' + dto.tempToken;
    const raw = await this.redisService.get(sessionKey);

    if (!raw) {
      throw new UnauthorizedException(
        'Mã xác thực đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.',
      );
    }

    const session = JSON.parse(raw);

    if (session.attempts >= 5) {
      await this.redisService.del(sessionKey);
      await this.redisService.del('2fa_cooldown:' + dto.tempToken);
      throw new UnauthorizedException(
        'Bạn đã nhập sai mã xác thực quá 5 lần. Vui lòng đăng nhập lại.',
      );
    }

    const incomingHash = createHash('sha256').update(dto.otp).digest('hex');
    const isMatch = timingSafeEqual(
      Buffer.from(incomingHash),
      Buffer.from(session.otpHash),
    );

    if (!isMatch) {
      session.attempts += 1;
      const ttl = await this.redisService.ttl(sessionKey);
      if (ttl > 0) {
        await this.redisService.set(sessionKey, JSON.stringify(session), ttl);
      }
      throw new UnauthorizedException(
        'Mã xác thực không chính xác. Bạn còn ' +
          (5 - session.attempts) +
          ' lần thử.',
      );
    }

    // Success -> clean up Redis session
    await this.redisService.del(sessionKey);
    await this.redisService.del('2fa_cooldown:' + dto.tempToken);

    const user = await this.prisma.user.findUnique({
      where: { userId: session.userId },
      include: { role: true },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException(
        'Tài khoản không tồn tại hoặc đã bị vô hiệu hóa.',
      );
    }

    await this.completeLogin(
      user,
      res,
      session.rememberMe,
      ipAddress ?? session.ipAddress,
      userAgent ?? session.userAgent,
      'PASSWORD',
    );
  }

  async resend2FA(
    dto: Resend2faDto,
    localeHeader?: string,
  ): Promise<{ success: boolean; message: string; cooldownSeconds: number }> {
    const sessionKey = '2fa_session:' + dto.tempToken;
    const cooldownKey = '2fa_cooldown:' + dto.tempToken;

    const raw = await this.redisService.get(sessionKey);
    if (!raw) {
      throw new BadRequestException(
        'Phiên xác thực đã hết hạn hoặc không tồn tại.',
      );
    }

    const cooldown = await this.redisService.get(cooldownKey);
    if (cooldown) {
      const ttl = await this.redisService.ttl(cooldownKey);
      throw new BadRequestException(
        'Vui lòng chờ ' + ttl + 's trước khi yêu cầu gửi lại mã.',
      );
    }

    const session = JSON.parse(raw);
    const user = await this.prisma.user.findUnique({
      where: { userId: session.userId },
    });

    if (!user) {
      throw new BadRequestException('Người dùng không tồn tại.');
    }

    const otp = randomInt(100000, 999999).toString();
    const otpHash = createHash('sha256').update(otp).digest('hex');

    session.otpHash = otpHash;
    session.attempts = 0;

    await this.redisService.set(sessionKey, JSON.stringify(session), 180);
    await this.redisService.set(cooldownKey, '1', 120); // 120s cooldown

    const locale: 'vi' | 'en' =
      dto.locale?.toLowerCase() === 'en' ||
      session.locale === 'en' ||
      localeHeader?.toLowerCase()?.startsWith('en')
        ? 'en'
        : 'vi';

    await this.mailService.queueOtpMail(
      user.email,
      user.fullName,
      otp,
      '2FA',
      3,
      locale,
    );

    return {
      success: true,
      message: 'Mã xác thực đã được gửi về email của bạn.',
      cooldownSeconds: 120,
    };
  }

  async forgotPassword(
    dto: ForgotPasswordDto,
    localeHeader?: string,
  ): Promise<{
    success: boolean;
    tempToken?: string;
    maskedEmail?: string;
    cooldownSeconds?: number;
    message: string;
  }> {
    const trimmed = dto.identifier.trim();
    const user = await this.prisma.user.findFirst({
      where: {
        OR: [
          { email: { equals: trimmed, mode: 'insensitive' } },
          { username: { equals: trimmed, mode: 'insensitive' } },
        ],
      },
    });

    // Enumeration prevention: tra ve thong bao pho thong ngay ca khi khong tim thay
    if (!user || !user.isActive) {
      return {
        success: true,
        message: 'Mã xác thực đã được gửi về email của bạn.',
      };
    }

    const locale: 'vi' | 'en' =
      dto.locale?.toLowerCase() === 'en' ||
      localeHeader?.toLowerCase()?.startsWith('en')
        ? 'en'
        : 'vi';

    // 24-hour daily reset limit check (Max X resets in 24 hours)
    const maxResetsPerDay = this.configService.get<number>(
      'auth.maxPasswordResetsPerDay',
      5,
    );
    const dailyCountKey = 'pwd_reset_daily_count:' + user.userId;
    const dailyCountRaw = await this.redisService.get(dailyCountKey);
    const dailyCount = dailyCountRaw ? parseInt(dailyCountRaw, 10) : 0;

    if (dailyCount >= maxResetsPerDay) {
      const ttl = await this.redisService.ttl(dailyCountKey);
      const hoursRemaining = Math.max(1, Math.ceil(ttl / 3600));
      const msg =
        locale === 'en'
          ? `You have reached the maximum password reset limit (${maxResetsPerDay} times per 24 hours). Please try again in ${hoursRemaining} hour(s) or contact IT support.`
          : `Bạn đã đạt giới hạn đổi mật khẩu qua OTP tối đa (${maxResetsPerDay} lần trong 24 giờ). Vui lòng thử lại sau ${hoursRemaining} giờ hoặc liên hệ quản trị viên IT.`;
      throw new BadRequestException(msg);
    }

    // Anti-spam cooldown per account: 120 seconds
    const cooldownKey = 'pwd_reset_cooldown:' + user.userId;
    const isCoolingDown = await this.redisService.get(cooldownKey);
    if (isCoolingDown) {
      const remaining = await this.redisService.ttl(cooldownKey);
      const remainingSeconds = remaining > 0 ? remaining : 120;
      const msg =
        locale === 'en'
          ? `Please wait ${remainingSeconds}s before requesting a new verification code.`
          : `Vui lòng đợi ${remainingSeconds} giây trước khi yêu cầu mã xác thực mới.`;
      throw new BadRequestException(msg);
    }

    // Set 120s cooldown
    await this.redisService.set(cooldownKey, '1', 120);

    const tempToken = randomUUID();
    const otp = randomInt(100000, 999999).toString();
    const otpHash = createHash('sha256').update(otp).digest('hex');

    await this.redisService.set(
      'pwd_reset:' + tempToken,
      JSON.stringify({
        userId: user.userId,
        otpHash,
        attempts: 0,
        locale,
      }),
      600, // 10 minutes
    );

    await this.mailService.queueOtpMail(
      user.email,
      user.fullName,
      otp,
      'PASSWORD_RESET',
      10,
      locale,
    );

    return {
      success: true,
      tempToken,
      maskedEmail: this.maskEmail(user.email),
      cooldownSeconds: 120,
      message: 'Mã xác thực đã được gửi về email của bạn.',
    };
  }

  async resetPassword(
    dto: ResetPasswordDto,
  ): Promise<{ success: boolean; message: string }> {
    const key = 'pwd_reset:' + dto.tempToken;
    const raw = await this.redisService.get(key);

    if (!raw) {
      throw new BadRequestException(
        'Mã xác thực đã hết hạn hoặc không hợp lệ. Vui lòng gửi lại yêu cầu.',
      );
    }

    const session = JSON.parse(raw);

    if (session.attempts >= 5) {
      await this.redisService.del(key);
      throw new BadRequestException(
        'Bạn đã nhập sai mã xác thực quá 5 lần. Vui lòng gửi lại yêu cầu.',
      );
    }

    const incomingHash = createHash('sha256').update(dto.otp).digest('hex');
    const isMatch = timingSafeEqual(
      Buffer.from(incomingHash),
      Buffer.from(session.otpHash),
    );

    if (!isMatch) {
      session.attempts += 1;
      const ttl = await this.redisService.ttl(key);
      if (ttl > 0) {
        await this.redisService.set(key, JSON.stringify(session), ttl);
      }
      throw new BadRequestException(
        'Mã xác thực không chính xác. Bạn còn ' +
          (5 - session.attempts) +
          ' lần thử.',
      );
    }

    // Success -> hash new password
    const hashedPassword = await bcrypt.hash(dto.newPassword, 10);

    await this.prisma.user.update({
      where: { userId: session.userId },
      data: {
        password: hashedPassword,
        passwordChangedAt: new Date(),
        mustChangePassword: false,
      },
    });

    // Cleanup Redis session & invalidate active Refresh Tokens
    await this.redisService.del(key);
    await this.redisService.del('rt_fingerprint:' + session.userId);
    await this.redisService.del('pwd_reset_cooldown:' + session.userId);

    // Increment 24-hour password reset counter
    const dailyCountKey = 'pwd_reset_daily_count:' + session.userId;
    const count = await this.redisService.incr(dailyCountKey);
    if (count === 1) {
      await this.redisService.expire(dailyCountKey, 86400); // 24 hours TTL
    }

    await this.prisma.auditLog
      ?.create({
        data: {
          actorId: session.userId,
          actionType: 'AUTH_PASSWORD_RESET',
          status: 'success',
          payloadDetails: {
            method: 'EMAIL_OTP',
          },
        },
      })
      ?.catch(() => {});

    return {
      success: true,
      message: 'Đặt lại mật khẩu thành công. Vui lòng đăng nhập lại.',
    };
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

    if (!email.toLowerCase().endsWith('@eiu.edu.vn')) {
      throw new UnauthorizedException(
        'Vui lòng sử dụng email trường (@eiu.edu.vn)',
      );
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
    let rtPayload: {
      sub: string;
      jti: string;
      authMethod?: 'PASSWORD' | 'GOOGLE';
      rememberMe?: boolean;
    };
    try {
      rtPayload = await this.jwtService.verifyAsync<{
        sub: string;
        jti: string;
        authMethod?: 'PASSWORD' | 'GOOGLE';
        rememberMe?: boolean;
      }>(refreshToken, {
        secret: this.configService.get<string>('jwt.refreshSecret'),
      });
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const { sub: userId } = rtPayload;
    const loginMethod: 'PASSWORD' | 'GOOGLE' =
      rtPayload.authMethod === 'GOOGLE' ? 'GOOGLE' : 'PASSWORD';
    const rememberMe =
      loginMethod === 'GOOGLE' ? true : Boolean(rtPayload.rememberMe);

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

    // 6. Generate new token pair (rotation), preserving loginMethod and rememberMe.
    const {
      accessToken: newAt,
      refreshToken: newRt,
      rtTtlSeconds,
    } = await this.generateTokens(user.userId, user.role.roleName, {
      loginMethod,
      rememberMe,
    });

    // 7. Overwrite fingerprint with new RT.
    await this.storeRefreshFingerprint(user.userId, newRt, rtTtlSeconds);

    // 8. Set new cookies with preserved persistence.
    this.setAuthCookies(res, newAt, newRt, rememberMe, loginMethod);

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
        isTwoFactorEnabled: true,
        role: { select: { roleName: true } },
      },
    });

    if (!user) {
      // Should never happen — JWT was valid and user existed at login.
      // If it does, the token is stale (user deleted after issuing).
      throw new UnauthorizedException('User not found');
    }

    let hasRegisteredFace: boolean | undefined = undefined;
    if (user.role.roleName === 'student') {
      const result: any[] = await this.prisma.$queryRaw`
        SELECT (face_embedding IS NOT NULL) as has_face_data
        FROM student_profile
        WHERE student_id = ${userId}::uuid
      `;
      hasRegisteredFace = result.length > 0 ? result[0].has_face_data : false;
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
      isTwoFactorEnabled: user.isTwoFactorEnabled,
      ...(user.role.roleName === 'student'
        ? {
            hasRegisteredFace: hasRegisteredFace ?? false,
            hasFaceRegistered: hasRegisteredFace ?? false,
          }
        : {}),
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

  /**
   * PATCH /auth/2fa/toggle — bật/tắt 2FA per-user cho admin và lecturer.
   * Defense-in-depth: kiểm tra role ở service layer dù RolesGuard đã chặn student.
   */
  async toggle2FA(
    userId: string,
    enabled: boolean,
  ): Promise<{ message: string; isTwoFactorEnabled: boolean }> {
    const user = await this.prisma.user.findUnique({
      where: { userId },
      include: { role: true },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('User not found or inactive');
    }

    if (!['admin', 'lecturer'].includes(user.role.roleName)) {
      throw new ForbiddenException(
        '2FA toggle is only available for admin and lecturer accounts',
      );
    }

    await this.prisma.user.update({
      where: { userId },
      data: { isTwoFactorEnabled: enabled },
    });

    await this.prisma.auditLog
      ?.create({
        data: {
          actorId: userId,
          actionType: 'AUTH_2FA_TOGGLE',
          status: 'success',
          payloadDetails: { enabled },
        },
      })
      ?.catch((e: unknown) => {
        this.logger.warn(
          `Failed to write AUTH_2FA_TOGGLE audit log: ${e instanceof Error ? e.message : String(e)}`,
        );
      });

    const message = enabled
      ? 'Đã kích hoạt xác thực 2 bước thành công'
      : 'Đã tắt xác thực 2 bước';

    return { message, isTwoFactorEnabled: enabled };
  }
}
