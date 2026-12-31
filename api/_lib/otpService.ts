import crypto from 'node:crypto';
import nodemailer from 'nodemailer';

export interface EmailConfig {
  provider: 'resend' | 'smtp' | 'none';
  hasSmtp: boolean;
  hasResend: boolean;
  resendApiKey: string;
  resendFrom: string;
  isResendSandbox: boolean;
  smtpUser: string;
  smtpPass: string;
  smtpHost: string;
  smtpPort: number;
  smtpFrom: string;
  isGmailSmtp: boolean;
}

export interface ApiRequestLike {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
  ip?: string;
  socket?: { remoteAddress?: string };
}

export interface ApiResponseLike {
  statusCode?: number;
  setHeader?: (name: string, value: string) => unknown;
  status?: (code: number) => { json: (payload: unknown) => unknown };
  json?: (payload: unknown) => unknown;
  end?: (chunk?: string) => unknown;
}

export const EMAIL_PATTERN = /^[a-zA-Z0-9._%+-]{1,64}@[a-zA-Z0-9.-]{1,120}\.[a-zA-Z]{2,24}$/;
export const OTP_TTL_MS = 10 * 60 * 1000;
export const OTP_COOLDOWN_MS = 45 * 1000;
const OTP_RATE_WINDOW_MS = 15 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_MAX_SENDS_PER_EMAIL = 6;
const OTP_MAX_SENDS_PER_IP = 30;

interface OtpRecord {
  email: string;
  codeHash: string;
  expiresAt: number;
  lastSentAt: number;
  attemptsLeft: number;
}

const EPHEMERAL_FALLBACK = crypto.randomBytes(32).toString('hex');
const otpStore = new Map<string, OtpRecord>();
const usedTokenHashes = new Map<string, number>();
const failedTokenAttempts = new Map<string, number>();
const emailSendHistory = new Map<string, number[]>();
const ipSendHistory = new Map<string, number[]>();

function cleanEnv(val: string | undefined): string {
  return (val || '').trim().replace(/^["']+|["']+$/g, '').trim();
}

export function getEmailConfig(): EmailConfig {
  const resendApiKey = cleanEnv(process.env.RESEND_API_KEY);
  const smtpUser = cleanEnv(process.env.SMTP_USER);
  const smtpPass = cleanEnv(process.env.SMTP_PASS).replace(/\s+/g, '');
  const smtpHost = cleanEnv(process.env.SMTP_HOST) || 'smtp.gmail.com';
  const smtpPort = Number(cleanEnv(process.env.SMTP_PORT).replace(/[^\d]/g, '')) || 465;
  const rawFrom = cleanEnv(process.env.EMAIL_FROM);
  const hasSmtp = Boolean(smtpUser && smtpPass);
  const hasResend = Boolean(resendApiKey);
  const isGmailSmtp = /gmail\.com|googlemail\.com/i.test(smtpHost);

  const resendFrom =
    rawFrom && rawFrom.includes('@') ? rawFrom : 'CampusRelay <onboarding@resend.dev>';
  const isResendSandbox = /onboarding@resend\.dev/i.test(resendFrom);

  // On Gmail SMTP, sending From a mismatched address (like onboarding@resend.dev)
  // causes rejections or spam filtering for other recipients.
  const smtpFrom =
    rawFrom &&
    rawFrom.includes('@') &&
    (!isGmailSmtp || (smtpUser && rawFrom.toLowerCase().includes(smtpUser.toLowerCase())))
      ? rawFrom
      : smtpUser
        ? `CampusRelay <${smtpUser}>`
        : resendFrom;

  // Prefer SMTP over Resend's sandbox sender because onboarding@resend.dev can only
  // deliver to the Resend account owner's own email address.
  const provider: 'resend' | 'smtp' | 'none' =
    hasResend && !isResendSandbox
      ? 'resend'
      : hasSmtp
        ? 'smtp'
        : hasResend
          ? 'resend'
          : 'none';

  return {
    provider,
    hasSmtp,
    hasResend,
    resendApiKey,
    resendFrom,
    isResendSandbox,
    smtpUser,
    smtpPass,
    smtpHost,
    smtpPort,
    smtpFrom,
    isGmailSmtp,
  };
}

// Deterministic across stateless serverless instances whenever SMTP/Resend env vars are set
// so /send and /verify succeed even if OTP_SIGNING_SECRET is not explicitly configured.
function getOtpSigningSecret(): string {
  const explicit = cleanEnv(process.env.OTP_SIGNING_SECRET);
  if (explicit.length >= 16) return explicit;
  const cfg = getEmailConfig();
  const seed = `${cfg.smtpUser}:${cfg.smtpPass}:${cfg.resendApiKey}`;
  if (seed !== '::') {
    return crypto.createHash('sha256').update(`campusrelay-otp-v1:${seed}`).digest('hex');
  }
  return EPHEMERAL_FALLBACK;
}

function hmacHex(input: string): string {
  return crypto.createHmac('sha256', getOtpSigningSecret()).update(input).digest('hex');
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const ab = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

function hashOtp(email: string, code: string, expiresAt: number): string {
  return hmacHex(`${email}:${code}:${expiresAt}`);
}

function signOtpToken(email: string, codeHash: string, expiresAt: number): string {
  const payload = Buffer.from(JSON.stringify({ e: email, h: codeHash, exp: expiresAt }), 'utf8').toString('base64url');
  const sig = hmacHex(`otp:${payload}`);
  return `${payload}.${sig}`;
}

function parseOtpToken(token: string): { e: string; h: string; exp: number } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;
  const expectedSig = hmacHex(`otp:${payload}`);
  if (!timingSafeEqualStr(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      e?: unknown;
      h?: unknown;
      exp?: unknown;
    };
    if (
      typeof parsed.e !== 'string' ||
      typeof parsed.h !== 'string' ||
      typeof parsed.exp !== 'number' ||
      !Number.isFinite(parsed.exp)
    ) {
      return null;
    }
    return { e: parsed.e, h: parsed.h, exp: parsed.exp };
  } catch {
    return null;
  }
}

export function signVerificationToken(email: string, verifiedAt: number): string {
  const payload = `${email}:${verifiedAt}`;
  const sig = hmacHex(payload);
  return Buffer.from(`${payload}:${sig}`, 'utf8').toString('base64url');
}

function pruneRateHistory(map: Map<string, number[]>, key: string, now: number): number[] {
  const list = (map.get(key) || []).filter((ts) => now - ts < OTP_RATE_WINDOW_MS);
  if (list.length === 0) {
    map.delete(key);
  } else {
    map.set(key, list);
  }
  return list;
}

function pruneCaches(now: number): void {
  if (otpStore.size > 200) {
    for (const [k, rec] of otpStore.entries()) {
      if (now > rec.expiresAt) otpStore.delete(k);
    }
  }
  if (usedTokenHashes.size > 500) {
    for (const [k, exp] of usedTokenHashes.entries()) {
      if (now > exp) usedTokenHashes.delete(k);
    }
  }
  if (failedTokenAttempts.size > 500) {
    failedTokenAttempts.clear();
  }
}

async function sendWithSmtp(
  host: string,
  port: number,
  user: string,
  pass: string,
  from: string,
  to: string,
  subject: string,
  text: string,
  html: string
): Promise<void> {
  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    requireTLS: port === 587,
    auth: { user, pass },
    tls: { minVersion: 'TLSv1.2' },
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 10000,
  });
  const info = await transporter.sendMail({
    from,
    to,
    envelope: { from: user, to },
    subject,
    text,
    html,
    headers: {
      'Auto-Submitted': 'auto-generated',
      'X-Auto-Response-Suppress': 'OOF, AutoReply',
    },
  });
  const acceptedCount = Array.isArray(info.accepted) ? info.accepted.length : 0;
  const rejectedList = Array.isArray(info.rejected) ? info.rejected.map(String) : [];
  if (acceptedCount === 0 || rejectedList.some((r) => r.toLowerCase() === to.toLowerCase())) {
    console.error('SMTP recipient rejected:', {
      acceptedCount,
      rejectedCount: rejectedList.length,
    });
    const rejErr = new Error('550 recipient address rejected by mail server.');
    (rejErr as { code?: string }).code = 'ERECIPIENT';
    throw rejErr;
  }
}

async function sendViaResend(
  apiKey: string,
  from: string,
  to: string,
  subject: string,
  text: string,
  html: string
): Promise<void> {
  const resp = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject,
      text,
      html,
    }),
  });
  if (!resp.ok) {
    const errBody = (await resp.json().catch(() => ({}))) as {
      message?: string;
      name?: string;
    };
    const detail = typeof errBody.message === 'string' ? errBody.message : '';
    const isOwnerOnlyLimit =
      resp.status === 403 ||
      /only send testing emails|verify a domain/i.test(detail);
    const err = new Error(
      isOwnerOnlyLimit
        ? 'RESEND_OWNER_ONLY_RESTRICTION'
        : `Email provider rejected delivery (${resp.status}).`
    );
    (err as { code?: string }).code = isOwnerOnlyLimit ? 'RESEND_OWNER_ONLY' : 'RESEND_ERROR';
    throw err;
  }
}

async function sendViaSmtpWithFallback(
  cfg: EmailConfig,
  recipientEmail: string,
  subject: string,
  textBody: string,
  htmlBody: string
): Promise<void> {
  try {
    await sendWithSmtp(
      cfg.smtpHost,
      cfg.smtpPort,
      cfg.smtpUser,
      cfg.smtpPass,
      cfg.smtpFrom,
      recipientEmail,
      subject,
      textBody,
      htmlBody
    );
  } catch (err) {
    const codeStr =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    const isConnIssue =
      codeStr === 'ETIMEDOUT' ||
      codeStr === 'ECONNECTION' ||
      codeStr === 'ESOCKET' ||
      codeStr === 'ECONNREFUSED';
    if (isConnIssue && cfg.isGmailSmtp && cfg.smtpPort !== 587) {
      await sendWithSmtp(
        cfg.smtpHost,
        587,
        cfg.smtpUser,
        cfg.smtpPass,
        cfg.smtpFrom,
        recipientEmail,
        subject,
        textBody,
        htmlBody
      );
      return;
    }
    throw err;
  }
}

async function sendOtpEmail(recipientEmail: string, code: string): Promise<void> {
  const cfg = getEmailConfig();
  const subject = `Your CampusRelay verification code: ${code}`;
  const textBody = [
    'Hi there,',
    '',
    `Your CampusRelay verification code is: ${code}`,
    '',
    'Enter this 6-digit code in the CampusRelay sign-up form to verify your email and finish creating your account. This code expires in 10 minutes.',
    '',
    'If you did not request this email, you can safely ignore it.',
    '',
    'CampusRelay Team',
  ].join('\n');
  const htmlBody = [
    '<!DOCTYPE html>',
    '<html lang="en">',
    '<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>CampusRelay Verification Code</title></head>',
    '<body style="margin:0; padding:24px 16px; background:#F4EFE6; font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Arial,sans-serif; color:#2B241E;">',
    '<div style="max-width:460px; margin:0 auto; background:#FCF9F4; border:1px solid #DDD3C4; border-radius:12px; padding:24px;">',
    '<p style="margin:0 0 8px; font-size:12px; font-weight:600; color:#8C6A43;">CampusRelay</p>',
    '<h1 style="margin:0 0 12px; font-size:20px; font-weight:600; color:#2B241E;">Verify your email address</h1>',
    '<p style="margin:0 0 16px; font-size:14px; line-height:1.5; color:#4A4036;">Hi there, enter the 6-digit code below in the CampusRelay sign-up form to verify your email and finish creating your account:</p>',
    `<p style="margin:0 0 16px; padding:14px; background:#F4EFE6; border:1px solid #C7B9A5; border-radius:8px; text-align:center; font-size:26px; font-weight:700; letter-spacing:4px; color:#2F4A3A; font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">${code}</p>`,
    '<p style="margin:0 0 12px; font-size:13px; line-height:1.5; color:#65594E;">This code expires in 10 minutes. If you did not request this email, you can safely ignore it.</p>',
    '<p style="margin:0; font-size:12px; color:#86786A;">CampusRelay Team</p>',
    '</div>',
    '</body>',
    '</html>',
  ].join('');

  if (cfg.provider === 'resend') {
    try {
      await sendViaResend(
        cfg.resendApiKey,
        cfg.resendFrom,
        recipientEmail,
        subject,
        textBody,
        htmlBody
      );
      return;
    } catch (err) {
      if (cfg.hasSmtp) {
        await sendViaSmtpWithFallback(cfg, recipientEmail, subject, textBody, htmlBody);
        return;
      }
      throw err;
    }
  }

  if (cfg.provider === 'smtp') {
    await sendViaSmtpWithFallback(cfg, recipientEmail, subject, textBody, htmlBody);
    return;
  }

  throw new Error('EMAIL_PROVIDER_NOT_CONFIGURED');
}

export function getOtpStatusPayload() {
  const cfg = getEmailConfig();
  return {
    configured: cfg.provider !== 'none',
    provider: cfg.provider,
    canSendToAnyEmail:
      cfg.provider === 'smtp' || (cfg.provider === 'resend' && !cfg.isResendSandbox),
  };
}

export async function handleSendEmailOtp(
  body: Record<string, unknown>,
  clientIp: string
): Promise<{ status: number; payload: Record<string, unknown> }> {
  const now = Date.now();
  pruneCaches(now);

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!email || email.length > 160 || /[\r\n]/.test(email) || !EMAIL_PATTERN.test(email)) {
    return { status: 400, payload: { error: 'Please enter a valid email address.' } };
  }

  const cfg = getEmailConfig();
  if (cfg.provider === 'none') {
    return {
      status: 503,
      payload: {
        configured: false,
        error:
          'Email OTP delivery is not configured on this deployment yet. Add SMTP_USER and SMTP_PASS (or a verified Resend domain key) in your hosting Environment Variables and redeploy.',
      },
    };
  }

  const existing = otpStore.get(email);
  if (existing && now - existing.lastSentAt < OTP_COOLDOWN_MS) {
    const waitSeconds = Math.ceil((OTP_COOLDOWN_MS - (now - existing.lastSentAt)) / 1000);
    return {
      status: 429,
      payload: {
        error: `Please wait ${waitSeconds}s before requesting another code.`,
        cooldownSeconds: waitSeconds,
      },
    };
  }

  const emailHistory = pruneRateHistory(emailSendHistory, email, now);
  const ipHistory = pruneRateHistory(ipSendHistory, clientIp.trim() || 'unknown', now);
  if (emailHistory.length >= OTP_MAX_SENDS_PER_EMAIL || ipHistory.length >= OTP_MAX_SENDS_PER_IP) {
    return {
      status: 429,
      payload: { error: 'Too many OTP requests. Please wait a few minutes and try again.' },
    };
  }

  const code = crypto.randomInt(100000, 1000000).toString();
  try {
    await sendOtpEmail(email, code);
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : '';
    const errCode =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    console.error('OTP email delivery failed:', errCode || 'delivery_error');
    if (errCode === 'RESEND_OWNER_ONLY') {
      return {
        status: 403,
        payload: {
          error:
            'Resend is in testing mode and only allows sending to the account owner email. Verify a domain in Resend or use Gmail SMTP (SMTP_USER + SMTP_PASS) so anyone can receive OTPs.',
        },
      };
    }
    if (errCode === 'EAUTH' || /535|invalid login|username and password not accepted/i.test(rawMsg)) {
      return {
        status: 502,
        payload: {
          error:
            'Gmail rejected the SMTP login. Double-check SMTP_USER and make sure SMTP_PASS is a valid 16-letter Gmail App Password (not your regular password).',
        },
      };
    }
    if (
      errCode === 'ETIMEDOUT' ||
      errCode === 'ECONNECTION' ||
      errCode === 'ESOCKET' ||
      errCode === 'ECONNREFUSED'
    ) {
      return {
        status: 504,
        payload: {
          error: 'Could not reach the email server in time. Please try again in a moment.',
        },
      };
    }
    if (errCode === 'ERECIPIENT' || /550|recipient|address rejected/i.test(rawMsg)) {
      return {
        status: 400,
        payload: {
          error:
            'That email address could not receive the OTP. Please double-check for typos and try again.',
        },
      };
    }
    return {
      status: 502,
      payload: {
        error:
          'Could not send the verification email right now. Please check your email settings and try again.',
      },
    };
  }

  const expiresAt = now + OTP_TTL_MS;
  const codeHash = hashOtp(email, code, expiresAt);
  const otpToken = signOtpToken(email, codeHash, expiresAt);

  otpStore.set(email, {
    email,
    codeHash,
    expiresAt,
    lastSentAt: now,
    attemptsLeft: OTP_MAX_ATTEMPTS,
  });
  emailHistory.push(now);
  emailSendHistory.set(email, emailHistory);
  ipHistory.push(now);
  ipSendHistory.set(clientIp.trim() || 'unknown', ipHistory);

  return {
    status: 200,
    payload: {
      sent: true,
      expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
      cooldownSeconds: Math.floor(OTP_COOLDOWN_MS / 1000),
      otpToken,
    },
  };
}

export function handleVerifyEmailOtp(
  body: Record<string, unknown>
): { status: number; payload: Record<string, unknown> } {
  const now = Date.now();
  pruneCaches(now);

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const code = typeof body.code === 'string' ? body.code.replace(/\D/g, '') : '';
  const otpToken = typeof body.otpToken === 'string' ? body.otpToken.trim() : '';

  if (!email || !EMAIL_PATTERN.test(email)) {
    return { status: 400, payload: { error: 'Please enter a valid email address.' } };
  }
  if (code.length !== 6) {
    return { status: 400, payload: { error: 'Please enter the 6-digit OTP sent to your email.' } };
  }

  // Primary: stateless HMAC-signed otpToken (works across Vercel serverless invocations)
  if (otpToken) {
    const parsed = parseOtpToken(otpToken);
    if (!parsed || parsed.e !== email) {
      return {
        status: 400,
        payload: { error: 'Invalid OTP session. Please click Send OTP again.' },
      };
    }
    if (now > parsed.exp) {
      return {
        status: 400,
        payload: { error: 'That OTP has expired. Please click Send OTP to get a new one.' },
      };
    }
    const tokenKey = hmacHex(`used:${otpToken}`);
    if (usedTokenHashes.has(tokenKey)) {
      return {
        status: 400,
        payload: { error: 'That OTP has already been used. Please click Send OTP to get a new one.' },
      };
    }
    const failures = failedTokenAttempts.get(tokenKey) || 0;
    if (failures >= OTP_MAX_ATTEMPTS) {
      return {
        status: 400,
        payload: { error: 'Too many wrong attempts. Please click Send OTP to request a new code.' },
      };
    }
    const candidateHash = hashOtp(email, code, parsed.exp);
    if (!timingSafeEqualStr(candidateHash, parsed.h)) {
      const nextFailures = failures + 1;
      failedTokenAttempts.set(tokenKey, nextFailures);
      const remaining = OTP_MAX_ATTEMPTS - nextFailures;
      if (remaining <= 0) {
        return {
          status: 400,
          payload: { error: 'Too many wrong attempts. Please click Send OTP to request a new code.' },
        };
      }
      return {
        status: 400,
        payload: {
          error: `Incorrect OTP. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
        },
      };
    }

    usedTokenHashes.set(tokenKey, parsed.exp);
    failedTokenAttempts.delete(tokenKey);
    otpStore.delete(email);
    return {
      status: 200,
      payload: {
        verified: true,
        verificationToken: signVerificationToken(email, now),
      },
    };
  }

  // Fallback: in-memory lookup (for stateful single-process servers)
  const record = otpStore.get(email);
  if (!record) {
    return {
      status: 400,
      payload: { error: 'No active OTP found for this email. Click Send OTP first.' },
    };
  }
  if (now > record.expiresAt) {
    otpStore.delete(email);
    return {
      status: 400,
      payload: { error: 'That OTP has expired. Please click Send OTP to get a new one.' },
    };
  }

  const candidateHash = hashOtp(email, code, record.expiresAt);
  if (!timingSafeEqualStr(candidateHash, record.codeHash)) {
    record.attemptsLeft -= 1;
    if (record.attemptsLeft <= 0) {
      otpStore.delete(email);
      return {
        status: 400,
        payload: { error: 'Too many wrong attempts. Please click Send OTP to request a new code.' },
      };
    }
    return {
      status: 400,
      payload: {
        error: `Incorrect OTP. ${record.attemptsLeft} attempt${record.attemptsLeft === 1 ? '' : 's'} remaining.`,
      },
    };
  }

  otpStore.delete(email);
  return {
    status: 200,
    payload: {
      verified: true,
      verificationToken: signVerificationToken(email, now),
    },
  };
}

export function extractClientIp(req: ApiRequestLike): string {
  const raw = req.headers?.['x-forwarded-for'];
  const first = Array.isArray(raw) ? raw[0] : typeof raw === 'string' ? raw.split(',')[0] : '';
  return (first || req.ip || req.socket?.remoteAddress || 'unknown').trim();
}

export function parseRequestBody(req: ApiRequestLike): Record<string, unknown> {
  if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string' && req.body.trim()) {
    try {
      const parsed = JSON.parse(req.body) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return {};
    }
  }
  return {};
}

export function sendJson(res: ApiResponseLike, status: number, payload: unknown): void {
  res.setHeader?.('Content-Type', 'application/json; charset=utf-8');
  res.setHeader?.('Cache-Control', 'no-store');
  res.setHeader?.('X-Content-Type-Options', 'nosniff');
  if (typeof res.status === 'function') {
    res.status(status).json(payload);
    return;
  }
  res.statusCode = status;
  res.end?.(JSON.stringify(payload));
}
