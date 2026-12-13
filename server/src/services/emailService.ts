import nodemailer from 'nodemailer';

export interface EmailPayload {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface EmailDeliveryResult {
  attempted: boolean;
  sent: boolean;
  provider: string;
  messageId?: string;
  error: string | null;
}

export interface CapturedEmail {
  to: string;
  from: string;
  subject: string;
  html: string;
  text: string;
  sentAt: string;
}

const capturedEmails: CapturedEmail[] = [];

export function getCapturedEmails(): CapturedEmail[] {
  return [...capturedEmails];
}

export function clearCapturedEmails(): void {
  capturedEmails.length = 0;
}

/**
 * Resolve frontend base URL used in email CTA links (e.g. https://flippedclassroom.site or https://flippedclassroom.site/dev).
 */
export function resolveAppBaseUrl(): string {
  const raw = process.env.APP_URL || process.env.CLIENT_URL || 'http://localhost:3000';
  return raw.trim().replace(/\/+$/, '');
}

function formatFromAddress(fallbackEmail: string): string {
  const fromName = (process.env.EMAIL_FROM_NAME || 'Học Liệu Số - Flipped Classroom').trim();
  const fromEmail = (process.env.EMAIL_FROM || fallbackEmail).trim();
  const safeName = fromName.replace(/"/g, '');
  return `"${safeName}" <${fromEmail}>`;
}

async function sendViaResend(payload: EmailPayload): Promise<EmailDeliveryResult> {
  const apiKey = (process.env.RESEND_API_KEY || process.env.EMAIL_API_KEY || '').trim();
  if (!apiKey) {
    return {
      attempted: true,
      sent: false,
      provider: 'resend',
      error: 'Chưa cấu hình RESEND_API_KEY trên máy chủ.',
    };
  }

  const fromEmail = (process.env.EMAIL_FROM || '').trim();
  if (!fromEmail) {
    return {
      attempted: true,
      sent: false,
      provider: 'resend',
      error: 'Chưa cấu hình EMAIL_FROM cho Resend (ví dụ: noreply@flippedclassroom.site).',
    };
  }

  const from = formatFromAddress(fromEmail);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [payload.to],
        subject: payload.subject,
        html: payload.html,
        text: payload.text,
      }),
      signal: controller.signal,
    });

    const body: any = await res.json().catch(() => ({}));

    if (!res.ok) {
      const errMsg = body?.message || body?.error || `Resend API trả về HTTP ${res.status}`;
      console.error('[EmailService] Resend API failed:', errMsg);
      return {
        attempted: true,
        sent: false,
        provider: 'resend',
        error: errMsg,
      };
    }

    return {
      attempted: true,
      sent: true,
      provider: 'resend',
      messageId: body?.id,
      error: null,
    };
  } catch (err: any) {
    const errMsg =
      err?.name === 'AbortError'
        ? 'Kết nối Resend API quá hạn (timeout 10s).'
        : err?.message || 'Không thể kết nối Resend API';
    console.error('[EmailService] Resend request error:', errMsg);
    return {
      attempted: true,
      sent: false,
      provider: 'resend',
      error: errMsg,
    };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Send transactional email via configured provider:
 * - 'resend'  : Resend HTTP API over HTTPS port 443 (recommended for Render / Vercel)
 * - 'smtp'    : SMTP via Nodemailer (e.g. Google SMTP on local / paid VPS)
 * - 'console' : Local dev & automated test capture (default)
 *
 * Never throws unhandled exceptions — always returns a structured EmailDeliveryResult.
 */
export async function sendEmail(payload: EmailPayload): Promise<EmailDeliveryResult> {
  const provider = (process.env.EMAIL_PROVIDER || 'console').trim().toLowerCase();

  if (process.env.EMAIL_SIMULATE_FAILURE === 'true') {
    return {
      attempted: true,
      sent: false,
      provider,
      error: 'Simulated email delivery failure',
    };
  }

  if (provider === 'resend') {
    return sendViaResend(payload);
  }

  if (provider === 'smtp') {
    const smtpUser = (process.env.SMTP_USER || '').trim();
    const smtpPass = (process.env.SMTP_PASS || '').trim();

    if (!smtpUser || !smtpPass) {
      return {
        attempted: true,
        sent: false,
        provider: 'smtp',
        error: 'Chưa cấu hình SMTP_USER hoặc SMTP_PASS cho SMTP trên máy chủ.',
      };
    }

    const host = (process.env.SMTP_HOST || 'smtp.gmail.com').trim();
    const port = Number(process.env.SMTP_PORT || 465);
    const secure =
      process.env.SMTP_SECURE !== undefined
        ? process.env.SMTP_SECURE.trim().toLowerCase() === 'true'
        : port === 465;

    const from = formatFromAddress(smtpUser);

    try {
      const transporter = nodemailer.createTransport({
        host,
        port,
        secure,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000,
      });

      const info = await transporter.sendMail({
        from,
        to: payload.to,
        subject: payload.subject,
        text: payload.text,
        html: payload.html,
      });

      return {
        attempted: true,
        sent: true,
        provider: 'smtp',
        messageId: info.messageId,
        error: null,
      };
    } catch (err: any) {
      const errMsg = err?.message || 'Không thể kết nối máy chủ SMTP';
      console.error('[EmailService] SMTP send failed:', errMsg);
      return {
        attempted: true,
        sent: false,
        provider: 'smtp',
        error: errMsg,
      };
    }
  }

  // Console mode (local dev & automated integration tests)
  const from = formatFromAddress(process.env.SMTP_USER || 'no-reply@flippedclassroom.local');
  const messageId = `console-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  if (process.env.EMAIL_CAPTURE === 'true') {
    capturedEmails.push({
      to: payload.to,
      from,
      subject: payload.subject,
      html: payload.html,
      text: payload.text,
      sentAt: new Date().toISOString(),
    });
  }

  if (process.env.EMAIL_SILENT !== 'true') {
    console.log('====================================================');
    console.log('[EmailService:console] Simulated email delivery');
    console.log(`From   : ${from}`);
    console.log(`To     : ${payload.to}`);
    console.log(`Subject: ${payload.subject}`);
    console.log('----------------------------------------------------');
    console.log(payload.text);
    console.log('====================================================');
  }

  return {
    attempted: true,
    sent: true,
    provider: 'console',
    messageId,
    error: null,
  };
}
