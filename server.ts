import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response } from 'express';
import {
  extractClientIp,
  getOtpStatusPayload,
  handleSendEmailOtp,
  handleVerifyEmailOtp,
  parseRequestBody,
} from './api/_lib/otpService.ts';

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
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});
app.use(express.json({ limit: '128kb' }));

app.get('/api/auth/email-otp/status', (_req: Request, res: Response) => {
  res.json(getOtpStatusPayload());
});

app.post('/api/auth/email-otp/send', async (req: Request, res: Response) => {
  const result = await handleSendEmailOtp(parseRequestBody(req), extractClientIp(req));
  res.status(result.status).json(result.payload);
});

app.post('/api/auth/email-otp/verify', (req: Request, res: Response) => {
  const result = handleVerifyEmailOtp(parseRequestBody(req));
  res.status(result.status).json(result.payload);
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
      const firstEntry = intents.entries().next().value;
      if (firstEntry) {
        const [oldId, oldIntent] = firstEntry;
        intents.delete(oldId);
        idempotencyIndex.delete(oldIntent.idempotencyKey);
      }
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
