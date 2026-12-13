import { UserRole } from '../models/User';

export interface WelcomeEmailTemplateParams {
  fullName: string;
  email: string;
  role: UserRole;
  initialPassword: string;
  loginUrl: string;
  profileUrl: string;
  isResend?: boolean;
}

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

const ROLE_LABELS: Record<UserRole, string> = {
  student: 'Học sinh',
  teacher: 'Giáo viên',
  admin: 'Quản trị viên',
};

export function escapeHtml(input: string): string {
  return String(input)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderWelcomeEmail(params: WelcomeEmailTemplateParams): RenderedEmail {
  const {
    fullName,
    email,
    role,
    initialPassword,
    loginUrl,
    profileUrl,
    isResend = false,
  } = params;

  const roleLabel = ROLE_LABELS[role] || 'Học sinh';
  const safeName = escapeHtml(fullName);
  const safeEmail = escapeHtml(email);
  const safePassword = escapeHtml(initialPassword);
  const safeRole = escapeHtml(roleLabel);
  const safeLoginUrl = escapeHtml(loginUrl);
  const safeProfileUrl = escapeHtml(profileUrl);

  const subject = isResend
    ? '[Học Liệu Số] Cấp lại thông tin đăng nhập Lớp Học Đảo Ngược'
    : '[Học Liệu Số] Thông tin tài khoản đăng nhập Lớp Học Đảo Ngược';

  const introParagraph = isResend
    ? `Quản trị viên vừa cấp lại mật khẩu khởi tạo mới cho tài khoản <strong>${safeRole}</strong> của bạn trên nền tảng <strong>Học Liệu Số — Lớp Học Đảo Ngược</strong>.`
    : `Tài khoản <strong>${safeRole}</strong> của bạn trên nền tảng <strong>Học Liệu Số — Lớp Học Đảo Ngược</strong> đã được Quản trị viên khởi tạo thành công.`;

  const html = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f1f5f9;padding:28px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 4px 16px rgba(15,23,42,0.06);">
          <!-- Header -->
          <tr>
            <td style="background-color:#006199;padding:28px 32px;text-align:left;">
              <div style="display:inline-block;background-color:#FFD444;color:#0f172a;font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.8px;padding:4px 10px;border-radius:999px;margin-bottom:10px;">
                Lớp Học Đảo Ngược
              </div>
              <h1 style="margin:0;color:#ffffff;font-size:22px;line-height:1.3;font-weight:800;">
                Học Liệu Số — Thông Tin Tài Khoản
              </h1>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:32px;">
              <p style="margin:0 0 14px 0;font-size:16px;line-height:1.6;">
                Xin chào <strong>${safeName}</strong>,
              </p>
              <p style="margin:0 0 22px 0;font-size:15px;line-height:1.65;color:#334155;">
                ${introParagraph} Vui lòng sử dụng thông tin đăng nhập dưới đây để bắt đầu truy cập kho học liệu:
              </p>

              <!-- Credentials Card -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f8fafc;border:1px solid #8ACFF8;border-radius:12px;margin-bottom:24px;">
                <tr>
                  <td style="padding:20px 22px;">
                    <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.6px;color:#006199;margin-bottom:12px;">
                      Thông tin đăng nhập của bạn
                    </div>
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="font-size:14px;line-height:1.6;">
                      <tr>
                        <td style="padding:5px 0;color:#64748b;width:155px;">Họ và tên:</td>
                        <td style="padding:5px 0;font-weight:700;color:#0f172a;">${safeName}</td>
                      </tr>
                      <tr>
                        <td style="padding:5px 0;color:#64748b;">Vai trò:</td>
                        <td style="padding:5px 0;font-weight:700;color:#006199;">${safeRole}</td>
                      </tr>
                      <tr>
                        <td style="padding:5px 0;color:#64748b;">Email (Gmail):</td>
                        <td style="padding:5px 0;font-family:Consolas,'Courier New',monospace;font-weight:700;color:#0f172a;">${safeEmail}</td>
                      </tr>
                      <tr>
                        <td style="padding:8px 0 4px 0;color:#64748b;">Mật khẩu khởi tạo:</td>
                        <td style="padding:8px 0 4px 0;">
                          <span style="display:inline-block;background-color:#FFD444;color:#0f172a;font-family:Consolas,'Courier New',monospace;font-size:16px;font-weight:800;letter-spacing:0.5px;padding:4px 12px;border-radius:8px;">
                            ${safePassword}
                          </span>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <!-- Primary CTA -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:24px;">
                <tr>
                  <td align="center">
                    <a href="${safeLoginUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#006199;color:#ffffff;text-decoration:none;font-size:15px;font-weight:700;padding:13px 28px;border-radius:10px;">
                      Đăng nhập ngay
                    </a>
                  </td>
                </tr>
              </table>

              <!-- Step-by-step instructions -->
              <div style="margin-bottom:22px;">
                <p style="margin:0 0 8px 0;font-size:14px;font-weight:700;color:#0f172a;">
                  Hướng dẫn đăng nhập lần đầu:
                </p>
                <ol style="margin:0;padding-left:20px;font-size:14px;line-height:1.7;color:#334155;">
                  <li>Nhấn nút <strong>Đăng nhập ngay</strong> hoặc mở đường dẫn: <a href="${safeLoginUrl}" style="color:#006199;word-break:break-all;">${safeLoginUrl}</a></li>
                  <li>Nhập địa chỉ Gmail và mật khẩu khởi tạo ở trên để đăng nhập vào hệ thống.</li>
                  <li>Truy cập mục <strong>Cài đặt tài khoản</strong> (<a href="${safeProfileUrl}" style="color:#006199;word-break:break-all;">${safeProfileUrl}</a>) để <strong>đổi sang mật khẩu cá nhân mới</strong> ngay sau khi đăng nhập.</li>
                </ol>
              </div>

              <!-- Security Warning -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#fffbeb;border-left:4px solid #FFD444;border-radius:0 8px 8px 0;">
                <tr>
                  <td style="padding:12px 16px;font-size:13px;line-height:1.6;color:#78350f;">
                    <strong>Lưu ý bảo mật:</strong> Đây là mật khẩu khởi tạo tạm thời. Vui lòng không chia sẻ email này cho người khác và đổi mật khẩu ngay sau lần đăng nhập đầu tiên.
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color:#f8fafc;border-top:1px solid #e2e8f0;padding:18px 32px;text-align:center;font-size:12px;color:#64748b;line-height:1.6;">
              Email được gửi tự động từ hệ thống <strong>Học Liệu Số — Lớp Học Đảo Ngược</strong>.<br />
              Nếu bạn gặp sự cố khi đăng nhập, vui lòng liên hệ Quản trị viên nhà trường.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const textIntro = isResend
    ? `Quản trị viên vừa cấp lại mật khẩu khởi tạo mới cho tài khoản ${roleLabel} của bạn trên nền tảng Học Liệu Số — Lớp Học Đảo Ngược.`
    : `Tài khoản ${roleLabel} của bạn trên nền tảng Học Liệu Số — Lớp Học Đảo Ngược đã được Quản trị viên khởi tạo thành công.`;

  const text = [
    `Xin chào ${fullName},`,
    '',
    textIntro,
    '',
    '--- THÔNG TIN ĐĂNG NHẬP ---',
    `Họ và tên        : ${fullName}`,
    `Vai trò          : ${roleLabel}`,
    `Email (Gmail)    : ${email}`,
    `Mật khẩu khởi tạo: ${initialPassword}`,
    '',
    '--- HƯỚNG DẪN ĐĂNG NHẬP ---',
    `1. Truy cập trang đăng nhập: ${loginUrl}`,
    '2. Nhập địa chỉ Gmail và mật khẩu khởi tạo ở trên.',
    `3. Vào Cài đặt tài khoản (${profileUrl}) để đổi sang mật khẩu cá nhân mới ngay sau khi đăng nhập.`,
    '',
    'Lưu ý bảo mật: Không chia sẻ thông tin đăng nhập này cho người khác.',
  ].join('\n');

  return { subject, html, text };
}
