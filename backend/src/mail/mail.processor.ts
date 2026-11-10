import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Job } from 'bullmq';
import * as nodemailer from 'nodemailer';
import { MAIL_QUEUE_NAME, SEND_OTP_JOB } from './constants/mail.constants';
import {
  renderOtpEmailHtml,
  renderOtpEmailText,
  OtpEmailOptions,
} from './templates/otp-email.template';

export interface SendOtpJobData {
  to: string;
  recipientName: string;
  otp: string;
  purpose: '2FA' | 'PASSWORD_RESET';
  expiresInMinutes: number;
  locale?: 'vi' | 'en';
}

@Processor(MAIL_QUEUE_NAME)
@Injectable()
export class MailProcessor extends WorkerHost {
  private readonly logger = new Logger(MailProcessor.name);
  private transporter: nodemailer.Transporter | null = null;

  constructor(private readonly configService: ConfigService) {
    super();
    this.initTransporter();
  }

  private initTransporter(): void {
    const host = this.configService.get<string>('mail.host', 'smtp.gmail.com');
    const port = this.configService.get<number>('mail.port', 587);
    const user = this.configService.get<string>('mail.user', '');
    const pass = this.configService.get<string>('mail.pass', '');

    if (!user || !pass) {
      this.logger.warn(
        'Email credentials (MAIL_USER / MAIL_PASS) are not fully configured. Emails will be logged to console in dev mode.',
      );
      this.transporter = null;
      return;
    }

    this.transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
      tls: {
        rejectUnauthorized: false,
      },
    });
  }

  async process(job: Job<SendOtpJobData>): Promise<void> {
    if (job.name === SEND_OTP_JOB) {
      await this.handleSendOtp(job.data);
    } else {
      this.logger.warn(`Unknown mail job name: ${job.name}`);
    }
  }

  private async handleSendOtp(data: SendOtpJobData): Promise<void> {
    const {
      to,
      recipientName,
      otp,
      purpose,
      expiresInMinutes,
      locale = 'vi',
    } = data;
    const is2FA = purpose === '2FA';
    const isEn = locale === 'en';

    const subject = isEn
      ? is2FA
        ? `[EIU Smart Attendance] Login verification code: ${otp}`
        : `[EIU Smart Attendance] Password reset request: ${otp}`
      : is2FA
        ? `[EIU Smart Attendance] Mã xác thực đăng nhập: ${otp}`
        : `[EIU Smart Attendance] Mã khôi phục mật khẩu: ${otp}`;

    const html = renderOtpEmailHtml({
      recipientName,
      otp,
      purpose,
      expiresInMinutes,
      locale,
    });

    const pass = this.configService.get<string>('mail.pass', '');
    const user = this.configService.get<string>('mail.user', '');

    // Nếu chưa có pass, fallback log ra console để test lập tức
    if (!pass || !this.transporter) {
      this.logger.warn(
        `\n=======================================================\n` +
          `[DEV OTP LOG] Purpose: ${purpose}\n` +
          `To: ${to} (${recipientName})\n` +
          `OTP: ${otp} (Valid for ${expiresInMinutes}m)\n` +
          `=======================================================`,
      );
      return;
    }

    const from = this.configService.get<string>(
      'mail.from',
      `"EIU Smart Attendance" <${user}>`,
    );

    const plainText = renderOtpEmailText({
      recipientName,
      otp,
      purpose,
      expiresInMinutes,
      locale,
    });

    try {
      const info = await this.transporter.sendMail({
        from,
        to,
        subject,
        text: plainText,
        html,
        headers: {
          'X-Priority': '1',
          'X-MSMail-Priority': 'High',
          Importance: 'High',
        },
      });

      this.logger.log(
        `Email sent successfully to ${to} (MessageId: ${info.messageId})`,
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error(`Failed to send email to ${to}: ${msg}`);
      throw err; // Ném lỗi để BullMQ retry nếu cần
    }
  }
}
