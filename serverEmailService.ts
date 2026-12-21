import nodemailer, { type Transporter } from 'nodemailer';

export interface GmailConfigStatus {
  configured: boolean;
  fromName: string;
  maskedUser: string;
  reason?: string;
}

export interface SendEmailParams {
  to: string;
  subject: string;
  headline: string;
  body: string;
  ctaLabel?: string;
  ctaUrl?: string;
  badge?: string;
  imageUrl?: string;
  logoUrl?: string;
}

export interface SendEmailResult {
  ok: boolean;
  sent: boolean;
  messageId?: string;
  error?: string;
}

export interface BulkEmailResult {
  configured: boolean;
  attempted: number;
  sent: number;
  failed: number;
  skipped: number;
  lastError?: string;
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeSafeUrl(rawUrl?: string): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return 'https://swaribet.shop/';
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return trimmed;
  }
  if (trimmed.startsWith('/')) {
    const base = (process.env.APP_URL || process.env.PUBLIC_APP_URL || 'https://swaribet.shop').replace(/\/+$/, '');
    return `${base}${trimmed}`;
  }
  return 'https://swaribet.shop/';
}

export function getGmailCredentials(): { user: string; pass: string; fromName: string } {
  const user = String(process.env.GMAIL_USER || '').trim();
  const pass = String(process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '').trim();
  const fromName = String(process.env.GMAIL_FROM_NAME || 'SwariBet').trim() || 'SwariBet';
  return { user, pass, fromName };
}

export function getGmailConfigStatus(): GmailConfigStatus {
  const { user, pass, fromName } = getGmailCredentials();
  if (!user || !pass) {
    return {
      configured: false,
      fromName,
      maskedUser: '',
      reason: 'Set GMAIL_USER and GMAIL_APP_PASSWORD in server environment variables to send live Gmail emails.',
    };
  }
  const [local, domain] = user.split('@');
  const maskedLocal =
    local && local.length > 2
      ? `${local.slice(0, 2)}${'*'.repeat(Math.min(6, local.length - 2))}`
      : '***';
  return {
    configured: true,
    fromName,
    maskedUser: domain ? `${maskedLocal}@${domain}` : maskedLocal,
  };
}

export function isDeliverablePlayerEmail(email?: string | null): boolean {
  const clean = String(email || '').trim().toLowerCase();
  if (!clean || clean.length > 180) return false;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean)) return false;
  // Exclude synthetic phone-auth placeholder domains
  if (clean.endsWith('@phone.swaribet.ke') || clean.endsWith('@swaribet.local') || clean.endsWith('@example.com')) {
    return false;
  }
  return true;
}

let cachedTransporterKey = '';
let cachedTransporter: Transporter | null = null;

function getGmailTransporter(): Transporter | null {
  const { user, pass } = getGmailCredentials();
  if (!user || !pass) return null;
  const key = `${user}:${pass.length}`;
  if (cachedTransporter && cachedTransporterKey === key) {
    return cachedTransporter;
  }
  cachedTransporterKey = key;
  cachedTransporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user, pass },
  });
  return cachedTransporter;
}

function resolveDefaultLogoUrl(): string {
  const base = (process.env.APP_URL || process.env.PUBLIC_APP_URL || 'https://swaribet.shop').replace(/\/+$/, '');
  return `${base}/api/app-icon.png?size=192`;
}

function buildSwariBetEmailHtml(params: SendEmailParams): string {
  const safeBadge = escapeHtml(params.badge || 'SWARIBET LIVE UPDATE');
  const safeHeadline = escapeHtml(params.headline);
  const safeBody = escapeHtml(params.body).replace(/\n/g, '<br/>');
  const safeCtaLabel = escapeHtml(params.ctaLabel || 'Open SwariBet');
  const safeCtaUrl = escapeHtml(sanitizeSafeUrl(params.ctaUrl));
  const rawImg = String(params.imageUrl || '').trim();
  const safeImgUrl = /^https?:\/\//i.test(rawImg) ? escapeHtml(rawImg) : '';
  const rawLogo = String(params.logoUrl || '').trim();
  const safeLogoUrl = escapeHtml(
    /^https?:\/\//i.test(rawLogo) ? rawLogo : resolveDefaultLogoUrl()
  );

  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /></head>
<body style="margin:0;padding:0;background:#070b12;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#f8fafc;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#070b12;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#0c121e;border:1px solid #1e293b;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="padding:16px 24px;background:#05080d;border-bottom:1px solid rgba(251,191,36,0.28);">
              <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="padding-right:12px;vertical-align:middle;">
                    <img src="${safeLogoUrl}" alt="SwariBet Logo" width="40" height="40" style="width:40px;height:40px;border-radius:10px;display:block;border:1px solid rgba(251,191,36,0.45);object-fit:cover;" />
                  </td>
                  <td style="vertical-align:middle;">
                    <div style="font-size:18px;font-weight:900;letter-spacing:0.3px;color:#ffffff;line-height:1.1;">Swari<span style="color:#fbbf24;">Bet</span></div>
                    <div style="font-size:10px;font-weight:700;letter-spacing:1px;color:#94a3b8;text-transform:uppercase;margin-top:2px;">Official Notification</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          ${safeImgUrl ? `<tr><td style="padding:0;background:#05080d;"><img src="${safeImgUrl}" alt="${safeHeadline}" width="600" style="width:100%;max-width:600px;height:auto;display:block;border:0;" /></td></tr>` : ''}
          <tr>
            <td style="padding:20px 24px 10px 24px;background:#0c121e;">
              <div style="font-size:11px;font-weight:800;letter-spacing:1px;color:#fbbf24;text-transform:uppercase;">${safeBadge}</div>
              <div style="margin-top:6px;font-size:22px;font-weight:800;color:#ffffff;line-height:1.25;">${safeHeadline}</div>
            </td>
          </tr>
          <tr>
            <td style="padding:24px;font-size:14px;line-height:1.65;color:#e2e8f0;background:#080c09;">
              <p style="margin:0 0 18px 0;">${safeBody}</p>
              <div style="margin-bottom:20px;display:inline-block;padding:5px 14px;border-radius:999px;background:linear-gradient(180deg,#dc2626,#7f1d1d);border:1px solid #fbbf24;font-size:12px;font-weight:900;font-style:italic;color:#ffffff;">Play &bull; Bet &bull; <span style="color:#fde047;">Win Big!</span></div><br/>
              <a href="${safeCtaUrl}" style="display:inline-block;padding:12px 24px;background:linear-gradient(180deg,#fde047,#f59e0b);border:1px solid #fef9c3;color:#050806;text-decoration:none;border-radius:999px;font-weight:900;font-size:13px;">${safeCtaLabel}</a>
            </td>
          </tr>
          <tr>
            <td style="padding:14px 24px;border-top:1px solid rgba(245,158,11,0.35);font-size:11px;color:#fcd34d;background:#050806;">
              SwariBet &middot; Play &bull; Bet &bull; Win Big! &middot; Play Responsibly (18+) &middot; swaribet.shop
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function sendSwariBetEmail(params: SendEmailParams): Promise<SendEmailResult> {
  if (!isDeliverablePlayerEmail(params.to)) {
    return { ok: false, sent: false, error: 'Recipient email is not deliverable.' };
  }
  const transporter = getGmailTransporter();
  if (!transporter) {
    return {
      ok: false,
      sent: false,
      error: 'Gmail is not configured. Set GMAIL_USER and GMAIL_APP_PASSWORD on the server.',
    };
  }
  const { user, fromName } = getGmailCredentials();
  const safeUrl = sanitizeSafeUrl(params.ctaUrl);
  const textBody = `${params.headline}\n\n${params.body}\n\n${params.ctaLabel || 'Open SwariBet'}: ${safeUrl}\n\nSwariBet (18+ Play Responsibly)`;

  try {
    const info = await transporter.sendMail({
      from: `"${fromName.replace(/"/g, '')}" <${user}>`,
      to: params.to.trim(),
      subject: String(params.subject || params.headline).slice(0, 140),
      priority: 'high',
      headers: {
        'X-Priority': '1 (Highest)',
        'X-MSMail-Priority': 'High',
        Importance: 'High',
      },
      text: textBody,
      html: buildSwariBetEmailHtml(params),
    });
    return { ok: true, sent: true, messageId: info.messageId };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to send Gmail message.';
    return { ok: false, sent: false, error: msg.slice(0, 240) };
  }
}

export async function sendBulkSwariBetEmails(params: {
  recipients: string[];
  subject: string;
  headline: string;
  body: string;
  ctaLabel?: string;
  ctaUrl?: string;
  badge?: string;
  imageUrl?: string;
  maxRecipients?: number;
}): Promise<BulkEmailResult> {
  const status = getGmailConfigStatus();
  const deduped = Array.from(
    new Set(
      params.recipients
        .map((r) => String(r || '').trim().toLowerCase())
        .filter((r) => isDeliverablePlayerEmail(r))
    )
  );
  const limit = Math.max(1, Math.min(200, params.maxRecipients || 80));
  const targetList = deduped.slice(0, limit);
  const skipped = Math.max(0, params.recipients.length - targetList.length);

  if (!status.configured) {
    return {
      configured: false,
      attempted: 0,
      sent: 0,
      failed: 0,
      skipped: params.recipients.length,
      lastError: status.reason,
    };
  }

  let sent = 0;
  let failed = 0;
  let lastError: string | undefined;

  for (const recipient of targetList) {
    const res = await sendSwariBetEmail({
      to: recipient,
      subject: params.subject,
      headline: params.headline,
      body: params.body,
      ctaLabel: params.ctaLabel,
      ctaUrl: params.ctaUrl,
      badge: params.badge,
      imageUrl: params.imageUrl,
    });
    if (res.sent) {
      sent += 1;
    } else {
      failed += 1;
      if (res.error) lastError = res.error;
    }
  }

  return {
    configured: true,
    attempted: targetList.length,
    sent,
    failed,
    skipped,
    lastError,
  };
}
