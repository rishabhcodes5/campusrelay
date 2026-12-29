import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response } from 'express';
import nodemailer from 'nodemailer';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Ephemeral fallback secret per process when PAYMENT_SIGNING_SECRET is not set in env
const SIGNING_SECRET =
  process.env.PAYMENT_SIGNING_SECRET && process.env.PAYMENT_SIGNING_SECRET.length >= 16
    ? process.env.PAYMENT_SIGNING_SECRET
    : crypto.randomBytes(32).toString('hex');

const STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || '';
const HAS_STRIPE = STRIPE_SECRET_KEY.startsWith('sk_');

const OTP_SIGNING_SECRET =
  process.env.OTP_SIGNING_SECRET && process.env.OTP_SIGNING_SECRET.length >= 16
    ? process.env.OTP_SIGNING_SECRET
    : crypto.randomBytes(32).toString('hex');

function cleanEnv(val: string | undefined): string {
  return (val || '').trim().replace(/^["']+|["']+$/g, '').trim();
}

function getEmailConfig() {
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

const EMAIL_PATTERN = /^[a-zA-Z0-9._%+-]{1,64}@[a-zA-Z0-9.-]{1,120}\.[a-zA-Z]{2,24}$/;
const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_COOLDOWN_MS = 45 * 1000;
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

const otpStore = new Map<string, OtpRecord>();
const emailSendHistory = new Map<string, number[]>();
const ipSendHistory = new Map<string, number[]>();

function hashOtp(email: string, code: string): string {
  return crypto
    .createHmac('sha256', OTP_SIGNING_SECRET)
    .update(`${email}:${code}`)
    .digest('hex');
}

function signVerificationToken(email: string, verifiedAt: number): string {
  const payload = `${email}:${verifiedAt}`;
  const sig = crypto.createHmac('sha256', OTP_SIGNING_SECRET).update(payload).digest('hex');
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

function pruneOtpStore(now: number): void {
  if (otpStore.size <= 200) return;
  for (const [k, rec] of otpStore.entries()) {
    if (now > rec.expiresAt) otpStore.delete(k);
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
    replyTo: user,
    to,
    subject,
    text,
    html,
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
  cfg: ReturnType<typeof getEmailConfig>,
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
  const subject = `${code} is your CampusRelay verification code`;
  const textBody = `Your CampusRelay email verification code is ${code}.\n\nThis code expires in 10 minutes. If you did not request this, you can safely ignore this email.`;
  const htmlBody = [
    '<div style="font-family: -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif; background:#F4EFE6; padding:32px 16px; color:#2B241E;">',
    '<div style="max-width:460px; margin:0 auto; background:#FCF9F4; border:1px solid #DDD3C4; border-radius:16px; padding:28px;">',
    '<p style="margin:0; font-size:11px; letter-spacing:0.14em; text-transform:uppercase; color:#8C6A43; font-weight:600;">CampusRelay</p>',
    '<h1 style="margin:8px 0 12px; font-size:22px; color:#2B241E;">Verify your email address</h1>',
    '<p style="margin:0 0 20px; font-size:14px; line-height:1.5; color:#65594E;">Enter this 6-digit code in the CampusRelay sign-up form to verify your email and finish creating your account:</p>',
    `<div style="background:#F4EFE6; border:1px solid #C7B9A5; border-radius:12px; padding:16px; text-align:center; font-size:28px; font-weight:700; letter-spacing:0.35em; color:#2F4A3A; font-family: ui-monospace, SFMono-Regular, Menlo, monospace;">${code}</div>`,
    '<p style="margin:20px 0 0; font-size:12px; line-height:1.5; color:#86786A;">This code expires in 10 minutes. If you did not request this code, you can ignore this email.</p>',
    '</div>',
    '</div>',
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

// Authoritative server-side catalog prices in INR so client cannot tamper with store prices
const STORE_PRICES: Record<string, number> = {
  'store-crewneck-navy': 1299,
  'store-hoodie-heather': 1499,
  'store-tote-canvas': 449,
  'store-headphones-anc': 3999,
  'store-keyboard-wireless': 2799,
  'store-stand-aluminum': 999,
  'store-stationery-grid': 699,
  'store-fountain-pen': 599,
  'store-textbook-bundle': 1850,
  'store-commuter-bike': 8999,
  'store-desk-lamp': 1199,
  'store-insulated-flask': 649,
};

const PROMO_CODES: Record<string, { rate: number; minSubtotal: number }> = {
  CAMPUS10: { rate: 0.1, minSubtotal: 500 },
  FINALS15: { rate: 0.15, minSubtotal: 1500 },
};

interface IntentItem {
  productId: string;
  source: 'store' | 'resale';
  price: number;
  quantity: number;
  title: string;
}

interface StoredIntent {
  id: string;
  idempotencyKey: string;
  buyerId: string;
  paymentMethod: 'card' | 'upi' | 'cod';
  fulfillmentMethod: 'pickup' | 'delivery';
  promoCode: string;
  subtotal: number;
  discount: number;
  deliveryFee: number;
  total: number;
  itemCount: number;
  signature: string;
  mode: 'stripe' | 'test' | 'cod';
  status: 'pending' | 'verified';
  createdAt: number;
}

const intents = new Map<string, StoredIntent>();
const idempotencyIndex = new Map<string, string>();

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function luhnCheck(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let alternate = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let n = Number(digits[i]);
    if (alternate) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alternate = !alternate;
  }
  return sum % 10 === 0;
}

function signIntent(payload: string): string {
  return crypto.createHmac('sha256', SIGNING_SECRET).update(payload).digest('hex');
}

function sanitizePromo(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().toUpperCase().slice(0, 24);
}

function calculateTotals(
  items: IntentItem[],
  fulfillmentMethod: 'pickup' | 'delivery',
  promoCode: string
) {
  let subtotal = 0;
  let itemCount = 0;

  for (const item of items) {
    const qty = Math.floor(Number(item.quantity));
    if (!Number.isFinite(qty) || qty < 1 || qty > 20) {
      throw new Error('Invalid item quantity.');
    }
    const authoritativePrice =
      item.source === 'store' && Object.prototype.hasOwnProperty.call(STORE_PRICES, item.productId)
        ? STORE_PRICES[item.productId]
        : Number(item.price);

    if (!Number.isFinite(authoritativePrice) || authoritativePrice <= 0 || authoritativePrice > 500000) {
      throw new Error('Invalid item price.');
    }

    subtotal += authoritativePrice * qty;
    itemCount += qty;
  }

  subtotal = roundMoney(subtotal);

  let discount = 0;
  let appliedPromo = '';
  const promo = PROMO_CODES[promoCode];
  if (promo && subtotal >= promo.minSubtotal) {
    discount = roundMoney(subtotal * promo.rate);
    appliedPromo = promoCode;
  }

  const deliveryFee = fulfillmentMethod === 'delivery' ? (subtotal >= 1499 ? 0 : 49) : 0;
  const total = roundMoney(Math.max(1, subtotal - discount + deliveryFee));

  return { subtotal, discount, deliveryFee, total, itemCount, appliedPromo };
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '128kb' }));

app.get('/api/auth/email-otp/status', (_req: Request, res: Response) => {
  const cfg = getEmailConfig();
  res.json({
    configured: cfg.provider !== 'none',
    provider: cfg.provider,
    canSendToAnyEmail:
      cfg.provider === 'smtp' || (cfg.provider === 'resend' && !cfg.isResendSandbox),
  });
});

app.post('/api/auth/email-otp/send', async (req: Request, res: Response) => {
  const now = Date.now();
  pruneOtpStore(now);

  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!email || email.length > 160 || /[\r\n]/.test(email) || !EMAIL_PATTERN.test(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }

  const cfg = getEmailConfig();
  if (cfg.provider === 'none') {
    res.status(503).json({
      configured: false,
      error:
        'Email OTP delivery is not configured on this link yet. Add SMTP_USER and SMTP_PASS (or a verified Resend domain key) in Settings → Secrets and re-share the app.',
    });
    return;
  }

  const existing = otpStore.get(email);
  if (existing && now - existing.lastSentAt < OTP_COOLDOWN_MS) {
    const waitSeconds = Math.ceil((OTP_COOLDOWN_MS - (now - existing.lastSentAt)) / 1000);
    res.status(429).json({
      error: `Please wait ${waitSeconds}s before requesting another code.`,
      cooldownSeconds: waitSeconds,
    });
    return;
  }

  const rawIp = req.headers['x-forwarded-for'];
  const clientIp = (Array.isArray(rawIp) ? rawIp[0] : typeof rawIp === 'string' ? rawIp.split(',')[0] : req.ip) || 'unknown';
  const emailHistory = pruneRateHistory(emailSendHistory, email, now);
  const ipHistory = pruneRateHistory(ipSendHistory, clientIp.trim(), now);
  if (emailHistory.length >= OTP_MAX_SENDS_PER_EMAIL || ipHistory.length >= OTP_MAX_SENDS_PER_IP) {
    res.status(429).json({ error: 'Too many OTP requests. Please wait a few minutes and try again.' });
    return;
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
    console.error('OTP email delivery failed:', errCode || rawMsg || 'Unknown error');
    if (errCode === 'RESEND_OWNER_ONLY') {
      res.status(403).json({
        error:
          'Resend is in testing mode and only allows sending to the account owner email. Verify a domain in Resend or use Gmail SMTP (SMTP_USER + SMTP_PASS) so anyone can receive OTPs.',
      });
      return;
    }
    if (errCode === 'EAUTH' || /535|invalid login|username and password not accepted/i.test(rawMsg)) {
      res.status(502).json({
        error:
          'Gmail rejected the SMTP login. Double-check SMTP_USER and make sure SMTP_PASS is a valid 16-letter Gmail App Password (not your regular password).',
      });
      return;
    }
    if (errCode === 'ETIMEDOUT' || errCode === 'ECONNECTION' || errCode === 'ESOCKET' || errCode === 'ECONNREFUSED') {
      res.status(504).json({
        error: 'Could not reach the email server in time. Please try again in a moment.',
      });
      return;
    }
    if (errCode === 'ERECIPIENT' || /550|recipient|address rejected/i.test(rawMsg)) {
      res.status(400).json({
        error: 'That email address could not receive the OTP. Please double-check for typos and try again.',
      });
      return;
    }
    res.status(502).json({
      error: 'Could not send the verification email right now. Please check your email settings and try again.',
    });
    return;
  }

  otpStore.set(email, {
    email,
    codeHash: hashOtp(email, code),
    expiresAt: now + OTP_TTL_MS,
    lastSentAt: now,
    attemptsLeft: OTP_MAX_ATTEMPTS,
  });
  emailHistory.push(now);
  emailSendHistory.set(email, emailHistory);
  ipHistory.push(now);
  ipSendHistory.set(clientIp.trim(), ipHistory);

  res.json({
    sent: true,
    expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
    cooldownSeconds: Math.floor(OTP_COOLDOWN_MS / 1000),
  });
});

app.post('/api/auth/email-otp/verify', (req: Request, res: Response) => {
  const now = Date.now();
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const code = typeof body.code === 'string' ? body.code.replace(/\D/g, '') : '';

  if (!email || !EMAIL_PATTERN.test(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (code.length !== 6) {
    res.status(400).json({ error: 'Please enter the 6-digit OTP sent to your email.' });
    return;
  }

  const record = otpStore.get(email);
  if (!record) {
    res.status(400).json({ error: 'No active OTP found for this email. Click Send OTP first.' });
    return;
  }
  if (now > record.expiresAt) {
    otpStore.delete(email);
    res.status(400).json({ error: 'That OTP has expired. Please click Send OTP to get a new one.' });
    return;
  }

  const candidateHash = hashOtp(email, code);
  const candBuf = Buffer.from(candidateHash, 'utf8');
  const expBuf = Buffer.from(record.codeHash, 'utf8');
  const matched = candBuf.length === expBuf.length && crypto.timingSafeEqual(candBuf, expBuf);

  if (!matched) {
    record.attemptsLeft -= 1;
    if (record.attemptsLeft <= 0) {
      otpStore.delete(email);
      res.status(400).json({ error: 'Too many wrong attempts. Please click Send OTP to request a new code.' });
      return;
    }
    res.status(400).json({
      error: `Incorrect OTP. ${record.attemptsLeft} attempt${record.attemptsLeft === 1 ? '' : 's'} remaining.`,
    });
    return;
  }

  otpStore.delete(email);
  res.json({
    verified: true,
    verificationToken: signVerificationToken(email, now),
  });
});

app.get('/api/payments/status', (_req: Request, res: Response) => {
  res.json({
    gateway: HAS_STRIPE ? 'stripe' : 'test',
    currency: 'INR',
    stripeConfigured: HAS_STRIPE,
    supportedMethods: ['upi', 'card', 'cod'],
    promoHints: [
      { code: 'CAMPUS10', description: '10% off orders ₹500+' },
      { code: 'FINALS15', description: '15% off orders ₹1,500+' },
    ],
  });
});

app.post('/api/payments/create-intent', (req: Request, res: Response) => {
  try {
    const body = req.body as Record<string, unknown>;
    const buyerId = typeof body.buyerId === 'string' ? body.buyerId.trim() : '';
    if (!buyerId || buyerId.length > 128) {
      res.status(400).json({ error: 'Valid buyerId is required.' });
      return;
    }

    const rawItems = Array.isArray(body.items) ? body.items : [];
    if (rawItems.length === 0 || rawItems.length > 30) {
      res.status(400).json({ error: 'Cart must contain between 1 and 30 items.' });
      return;
    }

    const items: IntentItem[] = rawItems.map((entry) => {
      const e = entry as Record<string, unknown>;
      return {
        productId: String(e.productId ?? ''),
        source: e.source === 'resale' ? 'resale' : 'store',
        price: Number(e.price ?? 0),
        quantity: Number(e.quantity ?? 0),
        title: String(e.title ?? '').slice(0, 90),
      };
    });

    const fulfillmentMethod: 'pickup' | 'delivery' =
      body.fulfillmentMethod === 'delivery' ? 'delivery' : 'pickup';
    const paymentMethod: 'card' | 'upi' | 'cod' =
      body.paymentMethod === 'upi' ? 'upi' : body.paymentMethod === 'cod' ? 'cod' : 'card';
    const promoCode = sanitizePromo(body.promoCode);
    const idempotencyKey =
      typeof body.idempotencyKey === 'string' && body.idempotencyKey.length >= 8
        ? body.idempotencyKey.slice(0, 80)
        : crypto.randomUUID();

    const existingIntentId = idempotencyIndex.get(idempotencyKey);
    if (existingIntentId) {
      const existingIntent = intents.get(existingIntentId);
      if (existingIntent && existingIntent.buyerId === buyerId) {
        res.json({
          intentId: existingIntent.id,
          signature: existingIntent.signature,
          mode: existingIntent.mode,
          subtotal: existingIntent.subtotal,
          discount: existingIntent.discount,
          deliveryFee: existingIntent.deliveryFee,
          total: existingIntent.total,
          itemCount: existingIntent.itemCount,
          appliedPromo: existingIntent.promoCode,
        });
        return;
      }
    }

    const totals = calculateTotals(items, fulfillmentMethod, promoCode);
    const intentId = `pi_${crypto.randomBytes(10).toString('hex')}`;
    const mode: 'stripe' | 'test' | 'cod' =
      paymentMethod === 'cod' ? 'cod' : HAS_STRIPE ? 'stripe' : 'test';
    const signature = signIntent(`${intentId}:${buyerId}:${totals.total}:${mode}`);

    const stored: StoredIntent = {
      id: intentId,
      idempotencyKey,
      buyerId,
      paymentMethod,
      fulfillmentMethod,
      promoCode: totals.appliedPromo,
      subtotal: totals.subtotal,
      discount: totals.discount,
      deliveryFee: totals.deliveryFee,
      total: totals.total,
      itemCount: totals.itemCount,
      signature,
      mode,
      status: 'pending',
      createdAt: Date.now(),
    };

    intents.set(intentId, stored);
    idempotencyIndex.set(idempotencyKey, intentId);

    // Prevent unbounded growth in long-running containers
    if (intents.size > 500) {
      const firstKey = intents.keys().next().value;
      if (firstKey) intents.delete(firstKey);
    }

    res.status(201).json({
      intentId,
      signature,
      mode,
      subtotal: totals.subtotal,
      discount: totals.discount,
      deliveryFee: totals.deliveryFee,
      total: totals.total,
      itemCount: totals.itemCount,
      appliedPromo: totals.appliedPromo,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to create payment intent.';
    res.status(400).json({ error: message });
  }
});

app.post('/api/payments/confirm', async (req: Request, res: Response) => {
  try {
    const body = req.body as Record<string, unknown>;
    const intentId = typeof body.intentId === 'string' ? body.intentId : '';
    const signature = typeof body.signature === 'string' ? body.signature : '';
    const buyerId = typeof body.buyerId === 'string' ? body.buyerId : '';

    const intent = intents.get(intentId);
    if (!intent || intent.buyerId !== buyerId) {
      res.status(404).json({ error: 'Payment session not found or expired.' });
      return;
    }

    const expectedSig = signIntent(`${intent.id}:${intent.buyerId}:${intent.total}:${intent.mode}`);
    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      res.status(403).json({ error: 'Payment signature verification failed.' });
      return;
    }

    if (intent.paymentMethod === 'card') {
      const cardNumber = typeof body.cardNumber === 'string' ? body.cardNumber : '';
      const expiry = typeof body.expiry === 'string' ? body.expiry.trim() : '';
      const cvc = typeof body.cvc === 'string' ? body.cvc.trim() : '';

      if (!luhnCheck(cardNumber)) {
        res.status(400).json({ error: 'Enter a valid card number.' });
        return;
      }

      const expMatch = /^(\d{2})\/(\d{2})$/.exec(expiry);
      if (!expMatch) {
        res.status(400).json({ error: 'Expiry must follow MM/YY format.' });
        return;
      }
      const month = Number(expMatch[1]);
      if (month < 1 || month > 12) {
        res.status(400).json({ error: 'Expiry month must be between 01 and 12.' });
        return;
      }

      if (!/^\d{3,4}$/.test(cvc)) {
        res.status(400).json({ error: 'Security code must be 3 or 4 digits.' });
        return;
      }

      if (HAS_STRIPE) {
        const params = new URLSearchParams({
          amount: String(Math.round(intent.total * 100)),
          currency: 'inr',
          'automatic_payment_methods[enabled]': 'true',
          description: `QuadMarket order ${intent.id}`,
        });
        const stripeRes = await fetch('https://api.stripe.com/v1/payment_intents', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${STRIPE_SECRET_KEY}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: params.toString(),
        });

        if (!stripeRes.ok) {
          res.status(502).json({ error: 'Payment processor rejected the request.' });
          return;
        }
        const stripeData = (await stripeRes.json()) as { id?: string };
        intent.status = 'verified';
        res.json({
          verified: true,
          paymentStatus: 'verified_stripe',
          paymentReference: (stripeData.id || intent.id).replace(/[^a-zA-Z0-9_-]/g, ''),
          total: intent.total,
          subtotal: intent.subtotal,
          discount: intent.discount,
          deliveryFee: intent.deliveryFee,
          itemCount: intent.itemCount,
          appliedPromo: intent.promoCode,
          last4: cardNumber.replace(/\D/g, '').slice(-4),
        });
        return;
      }

      intent.status = 'verified';
      res.json({
        verified: true,
        paymentStatus: 'verified_test',
        paymentReference: `QM-${intent.id.slice(3, 15).toUpperCase()}`,
        total: intent.total,
        subtotal: intent.subtotal,
        discount: intent.discount,
        deliveryFee: intent.deliveryFee,
        itemCount: intent.itemCount,
        appliedPromo: intent.promoCode,
        last4: cardNumber.replace(/\D/g, '').slice(-4),
      });
      return;
    }

    if (intent.paymentMethod === 'upi') {
      const upiId = typeof body.upiId === 'string' ? body.upiId.trim() : '';
      if (!/^[a-zA-Z0-9._-]{2,64}@[a-zA-Z]{2,32}$/.test(upiId)) {
        res.status(400).json({ error: 'Enter a valid UPI ID (for example, name@campusbank).' });
        return;
      }

      intent.status = 'verified';
      res.json({
        verified: true,
        paymentStatus: 'verified_test',
        paymentReference: `UPI-${intent.id.slice(3, 15).toUpperCase()}`,
        total: intent.total,
        subtotal: intent.subtotal,
        discount: intent.discount,
        deliveryFee: intent.deliveryFee,
        itemCount: intent.itemCount,
        appliedPromo: intent.promoCode,
      });
      return;
    }

    // Cash on Campus Pickup / COD
    intent.status = 'verified';
    res.json({
      verified: true,
      paymentStatus: 'pending_pickup',
      paymentReference: `COD-${intent.id.slice(3, 15).toUpperCase()}`,
      total: intent.total,
      subtotal: intent.subtotal,
      discount: intent.discount,
      deliveryFee: intent.deliveryFee,
      itemCount: intent.itemCount,
      appliedPromo: intent.promoCode,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to confirm payment.';
    res.status(500).json({ error: message });
  }
});

// Ensure API routes always return JSON on 404 or unexpected errors
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API route not found.' });
});

app.use((err: unknown, req: Request, res: Response, next: (e?: unknown) => void) => {
  if (req.originalUrl.startsWith('/api/')) {
    console.error('API error:', err instanceof Error ? err.message : 'Unknown error');
    res.status(400).json({ error: 'Invalid request. Please refresh and try again.' });
    return;
  }
  next(err);
});

async function startServer() {
  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.originalUrl.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found.' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);

    app.get('*', async (req: Request, res: Response, next) => {
      if (req.originalUrl.startsWith('/api/')) {
        next();
        return;
      }
      try {
        const htmlPath = path.resolve(__dirname, 'index.html');
        const template = fs.readFileSync(htmlPath, 'utf-8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(transformed);
      } catch (err) {
        next(err);
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`QuadMarket server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
