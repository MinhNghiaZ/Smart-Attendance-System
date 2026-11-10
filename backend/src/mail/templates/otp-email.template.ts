export interface OtpEmailOptions {
  recipientName: string;
  otp: string;
  purpose: '2FA' | 'PASSWORD_RESET';
  expiresInMinutes: number;
  locale?: 'vi' | 'en';
}

export function renderOtpEmailHtml(options: OtpEmailOptions): string {
  const {
    recipientName,
    otp,
    purpose,
    expiresInMinutes,
    locale = 'vi',
  } = options;
  const isEn = locale === 'en';
  const is2FA = purpose === '2FA';

  const title = isEn
    ? is2FA
      ? 'Login Verification Code (2FA)'
      : 'Password Reset Request'
    : is2FA
      ? 'Mã xác thực đăng nhập (2FA)'
      : 'Yêu cầu khôi phục mật khẩu';

  const subtitle = isEn
    ? is2FA
      ? 'You are signing in to the EIU Smart Attendance system.'
      : 'We received a request to reset the password for your account.'
    : is2FA
      ? 'Bạn đang thực hiện đăng nhập vào hệ thống Điểm danh Thông minh EIU.'
      : 'Hệ thống nhận được yêu cầu đặt lại mật khẩu cho tài khoản của bạn.';

  const systemSubtitle = isEn
    ? 'Smart Biometric Attendance System'
    : 'Hệ Thống Điểm Danh Sinh Trắc Học Thông Minh';

  const greeting = isEn
    ? `Dear ${recipientName || 'User'},`
    : `Xin chào, ${recipientName || 'bạn'}!`;

  const description = isEn
    ? `${subtitle} Below is your One-Time Password (OTP):`
    : `${subtitle} Dưới đây là mã xác thực dùng một lần (OTP) của bạn:`;

  const otpLabel = isEn ? 'YOUR VERIFICATION CODE' : 'MÃ XÁC THỰC CỦA BẠN';

  const expiryNote = isEn
    ? `⏱ Code expires in ${expiresInMinutes} minutes`
    : `⏱ Mã có hiệu lực trong vòng ${expiresInMinutes} phút`;

  const securityNotice = isEn
    ? '<strong>Security Notice:</strong> Never share this code with anyone. System administrators will never ask for your OTP. If you did not make this request, please disregard this email or contact IT support immediately.'
    : '<strong>Lưu ý bảo mật:</strong> Tuyệt đối không chia sẻ mã này cho bất kỳ ai. Nhân viên quản trị hệ thống sẽ không bao giờ yêu cầu bạn cung cấp mã OTP. Nếu bạn không thực hiện yêu cầu này, vui lòng bỏ qua email hoặc liên hệ ngay với quản trị viên IT.';

  const footerCopyright = isEn
    ? `© ${new Date().getFullYear()} Eastern International University (EIU). All rights reserved.`
    : `© ${new Date().getFullYear()} Trường Đại học Quốc tế Miền Đông (EIU). Toàn quyền bảo lưu.`;

  const footerAuto = isEn
    ? 'This is an automated email. Please do not reply to this message.'
    : 'Email này được gửi tự động từ hệ thống. Vui lòng không phản hồi lại email này.';

  return `
<!DOCTYPE html>
<html lang="${isEn ? 'en' : 'vi'}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <style>
    body {
      margin: 0;
      padding: 0;
      background-color: #f4f6f9;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      color: #333333;
    }
    .container {
      max-width: 580px;
      margin: 30px auto;
      background: #ffffff;
      border-radius: 12px;
      overflow: hidden;
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.06);
      border: 1px solid #e5e9f2;
    }
    .header {
      background: linear-gradient(135deg, #004b93 0%, #002b55 100%);
      padding: 28px 24px;
      text-align: center;
      color: #ffffff;
    }
    .header h1 {
      margin: 0;
      font-size: 22px;
      letter-spacing: 0.5px;
      font-weight: 700;
    }
    .header p {
      margin: 6px 0 0;
      font-size: 13px;
      color: #e0e9f8;
    }
    .content {
      padding: 32px 28px;
    }
    .greeting {
      font-size: 16px;
      margin-bottom: 16px;
      font-weight: 600;
    }
    .description {
      font-size: 14px;
      line-height: 1.6;
      color: #555555;
      margin-bottom: 24px;
    }
    .otp-box {
      background: #f8fafc;
      border: 2px dashed #004b93;
      border-radius: 10px;
      padding: 20px;
      text-align: center;
      margin-bottom: 24px;
    }
    .otp-label {
      font-size: 12px;
      font-weight: 600;
      color: #64748b;
      text-transform: uppercase;
      letter-spacing: 1px;
      margin-bottom: 8px;
    }
    .otp-code {
      font-size: 36px;
      font-weight: 800;
      letter-spacing: 8px;
      color: #004b93;
      margin: 0;
      font-family: 'Courier New', Courier, monospace;
    }
    .expiry-note {
      font-size: 13px;
      color: #e11d48;
      font-weight: 500;
      margin-top: 10px;
    }
    .security-notice {
      background-color: #fffbeb;
      border-left: 4px solid #f59e0b;
      padding: 12px 16px;
      border-radius: 4px;
      font-size: 13px;
      color: #92400e;
      line-height: 1.5;
      margin-bottom: 24px;
    }
    .footer {
      background-color: #f8fafc;
      padding: 20px 24px;
      text-align: center;
      font-size: 12px;
      color: #94a3b8;
      border-top: 1px solid #e2e8f0;
    }
    .footer p {
      margin: 4px 0;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>EIU SMART ATTENDANCE</h1>
      <p>${systemSubtitle}</p>
    </div>
    <div class="content">
      <div class="greeting">${greeting}</div>
      <div class="description">${description}</div>
      <div class="otp-box">
        <div class="otp-label">${otpLabel}</div>
        <div class="otp-code">${otp}</div>
        <div class="expiry-note">${expiryNote}</div>
      </div>
      <div class="security-notice">
        ${securityNotice}
      </div>
    </div>
    <div class="footer">
      <p>${footerCopyright}</p>
      <p>${footerAuto}</p>
    </div>
  </div>
</body>
</html>
  `.trim();
}

export function renderOtpEmailText(options: OtpEmailOptions): string {
  const {
    recipientName,
    otp,
    purpose,
    expiresInMinutes,
    locale = 'vi',
  } = options;
  const isEn = locale === 'en';
  const is2FA = purpose === '2FA';

  if (isEn) {
    if (is2FA) {
      return `Dear ${recipientName || 'User'},\n\nYour login verification code (2FA) is: ${otp}\nThis code will expire in ${expiresInMinutes} minutes.\n\nNever share this code with anyone. If you did not make this request, please disregard this email.`;
    }
    return `Dear ${recipientName || 'User'},\n\nYour password reset code is: ${otp}\nThis code will expire in ${expiresInMinutes} minutes.\n\nNever share this code with anyone. If you did not make this request, please disregard this email.`;
  }

  if (is2FA) {
    return `Xin chào ${recipientName || 'bạn'},\n\nMã xác thực đăng nhập (2FA) của bạn là: ${otp}\nMã có hiệu lực trong vòng ${expiresInMinutes} phút.\n\nTuyệt đối không chia sẻ mã này cho bất kỳ ai. Nếu bạn không thực hiện yêu cầu này, vui lòng bỏ qua email.`;
  }
  return `Xin chào ${recipientName || 'bạn'},\n\nMã khôi phục mật khẩu của bạn là: ${otp}\nMã có hiệu lực trong vòng ${expiresInMinutes} phút.\n\nTuyệt đối không chia sẻ mã này cho bất kỳ ai. Nếu bạn không thực hiện yêu cầu này, vui lòng bỏ qua email.`;
}
