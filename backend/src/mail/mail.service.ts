import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { Queue } from 'bullmq';
import { MAIL_QUEUE_NAME, SEND_OTP_JOB } from './constants/mail.constants';
import type { SendOtpJobData } from './mail.processor';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(
    @InjectQueue(MAIL_QUEUE_NAME)
    private readonly mailQueue: Queue<SendOtpJobData>,
  ) {}

  /**
   * Đẩy yêu cầu gửi mã OTP vào hàng đợi BullMQ để xử lý ngầm (asynchronous).
   * Không làm block main event loop hay làm chậm HTTP response.
   */
  async queueOtpMail(
    to: string,
    recipientName: string,
    otp: string,
    purpose: '2FA' | 'PASSWORD_RESET',
    expiresInMinutes: number = 3,
    locale: 'vi' | 'en' = 'vi',
  ): Promise<void> {
    try {
      await this.mailQueue.add(
        SEND_OTP_JOB,
        {
          to,
          recipientName,
          otp,
          purpose,
          expiresInMinutes,
          locale,
        },
        {
          attempts: 3,
          backoff: {
            type: 'exponential',
            delay: 3000,
          },
          removeOnComplete: true,
          removeOnFail: false,
        },
      );
      this.logger.log(`Queued OTP mail job for ${to} (${purpose})`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error(`Failed to queue OTP mail job for ${to}: ${msg}`);
      throw err;
    }
  }
}
