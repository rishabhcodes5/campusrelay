import { useEffect, useState } from 'react';
import { CheckCircle2, Lock, Minus, Plus, Trash2, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, parseFirestoreUserMessage } from '../lib/firebase';
import { ProductMedia } from './ProductMedia';
import { CAMPUS_PICKUP_SPOTS } from '../data/storeCatalog';
import {
  BLUEPRINT_LIMITS,
  formatPrice,
  sanitizeIdSegment,
} from '../types/marketplace';
import type {
  CartEntry,
  FulfillmentMethod,
  PaymentMethod,
  PaymentStatus,
  UserProfile,
} from '../types/marketplace';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  items: CartEntry[];
  user: User | null;
  profile: UserProfile | null;
  onSignIn: () => Promise<void>;
  onUpdateQty: (itemId: string, delta: number) => void;
  onRemoveItem: (itemId: string) => void;
  onClearCart: () => Promise<void>;
  onViewOrders: () => void;
}

interface GatewayStatus {
  gateway: 'stripe' | 'test';
  stripeConfigured: boolean;
}

interface ConfirmedReceipt {
  orderId: string;
  paymentReference: string;
  paymentStatus: PaymentStatus;
  total: number;
  subtotal: number;
  discount: number;
  deliveryFee: number;
  fulfillmentMethod: FulfillmentMethod;
  campusAddress: string;
  itemCount: number;
}

export function CartDrawer({
  open,
  onClose,
  items,
  user,
  profile,
  onSignIn,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onViewOrders,
}: CartDrawerProps) {
  const [step, setStep] = useState<'cart' | 'checkout' | 'confirmed'>('cart');
  const [gateway, setGateway] = useState<GatewayStatus>({
    gateway: 'test',
    stripeConfigured: false,
  });

  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState('');
  const [promoMessage, setPromoMessage] = useState('');

  const [fulfillmentMethod, setFulfillmentMethod] = useState<FulfillmentMethod>('pickup');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('card');
  const [buyerName, setBuyerName] = useState('');
  const [phone, setPhone] = useState('');
  const [campusAddress, setCampusAddress] = useState(CAMPUS_PICKUP_SPOTS[0]);

  const [cardNumber, setCardNumber] = useState('');
  const [expiry, setExpiry] = useState('');
  const [cvc, setCvc] = useState('');
  const [upiId, setUpiId] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState<ConfirmedReceipt | null>(null);

  useEffect(() => {
    if (!open) return;
    setBuyerName((prev) => prev || profile?.displayName || user?.displayName || '');
    setPhone((prev) => prev || profile?.phone || '');
    if (profile?.dormAddress && fulfillmentMethod === 'delivery') {
      setCampusAddress(profile.dormAddress);
    }

    fetch('/api/payments/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && (data.gateway === 'stripe' || data.gateway === 'test')) {
          setGateway({
            gateway: data.gateway,
            stripeConfigured: Boolean(data.stripeConfigured),
          });
        }
      })
      .catch(() => {
        // Keep honest test-mode default if status endpoint is unreachable
      });
  }, [open, user, profile, fulfillmentMethod]);

  if (!open) return null;

  const subtotal = Math.round(
    items.reduce((sum, item) => sum + item.price * item.quantity, 0) * 100
  ) / 100;

  let discount = 0;
  if (appliedPromo === 'CAMPUS10' && subtotal >= 25) {
    discount = Math.round(subtotal * 0.1 * 100) / 100;
  } else if (appliedPromo === 'FINALS15' && subtotal >= 60) {
    discount = Math.round(subtotal * 0.15 * 100) / 100;
  }

  const deliveryFee = fulfillmentMethod === 'delivery' ? (subtotal >= 75 ? 0 : 4.99) : 0;
  const total = Math.round(Math.max(0, subtotal - discount + deliveryFee) * 100) / 100;

  const handleApplyPromo = () => {
    const code = promoInput.trim().toUpperCase();
    if (code === 'CAMPUS10') {
      if (subtotal < 25) {
        setPromoMessage('CAMPUS10 requires a $25 minimum subtotal.');
        return;
      }
      setAppliedPromo('CAMPUS10');
      setPromoMessage('10% student discount applied.');
    } else if (code === 'FINALS15') {
      if (subtotal < 60) {
        setPromoMessage('FINALS15 requires a $60 minimum subtotal.');
        return;
      }
      setAppliedPromo('FINALS15');
      setPromoMessage('15% finals discount applied.');
    } else if (!code) {
      setAppliedPromo('');
      setPromoMessage('');
    } else {
      setAppliedPromo('');
      setPromoMessage('Code not recognized. Try CAMPUS10 or FINALS15.');
    }
  };

  const formatCardInput = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 16);
    return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
  };

  const formatExpiryInput = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 4);
    if (digits.length <= 2) return digits;
    return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!user) {
      await onSignIn();
      return;
    }

    const cleanName = buyerName.trim().slice(0, BLUEPRINT_LIMITS.maxDisplayName);
    const cleanPhone = phone.trim().slice(0, BLUEPRINT_LIMITS.maxPhone);
    const cleanAddress = campusAddress.trim().slice(0, BLUEPRINT_LIMITS.maxAddress);

    if (cleanName.length < 2) {
      setError('Enter your full name for order pickup verification.');
      return;
    }
    if (cleanPhone.length < 6) {
      setError('Enter a valid phone number so we can notify you when ready.');
      return;
    }
    if (cleanAddress.length < 2) {
      setError('Select a campus pickup point or enter your dorm address.');
      return;
    }

    setSubmitting(true);
    try {
      const idempotencyKey = `qm_${sanitizeIdSegment(user.uid)}_${Date.now()}`;
      const intentRes = await fetch('/api/payments/create-intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          buyerId: user.uid,
          items: items.map((i) => ({
            productId: i.productId,
            source: i.source,
            price: i.price,
            quantity: i.quantity,
            title: i.title,
          })),
          fulfillmentMethod,
          paymentMethod,
          promoCode: appliedPromo,
          idempotencyKey,
        }),
      });

      const intentData = (await intentRes.json()) as {
        error?: string;
        intentId: string;
        signature: string;
      };
      if (!intentRes.ok) {
        throw new Error(intentData.error || 'Could not start checkout session.');
      }

      const confirmRes = await fetch('/api/payments/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          intentId: intentData.intentId,
          signature: intentData.signature,
          buyerId: user.uid,
          cardNumber,
          expiry,
          cvc,
          upiId,
        }),
      });

      const confirmData = (await confirmRes.json()) as {
        error?: string;
        verified: boolean;
        paymentStatus: PaymentStatus;
        paymentReference: string;
        total: number;
        subtotal: number;
        discount: number;
        deliveryFee: number;
        itemCount: number;
        appliedPromo: string;
      };
      if (!confirmRes.ok || !confirmData.verified) {
        throw new Error(confirmData.error || 'Payment verification failed.');
      }

      const orderId = `ord_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const batch = writeBatch(db);
      const orderRef = doc(db, 'orders', orderId);

      batch.set(orderRef, {
        id: orderId,
        buyerId: user.uid,
        buyerName: cleanName,
        fulfillmentMethod,
        campusAddress: cleanAddress,
        phone: cleanPhone,
        paymentMethod,
        paymentStatus: confirmData.paymentStatus,
        paymentReference: confirmData.paymentReference,
        promoCode: confirmData.appliedPromo || '',
        subtotal: confirmData.subtotal,
        discount: confirmData.discount,
        deliveryFee: confirmData.deliveryFee,
        total: confirmData.total,
        itemCount: confirmData.itemCount,
        status: 'confirmed',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      items.forEach((item, idx) => {
        const lineId = `line_${idx + 1}_${sanitizeIdSegment(item.productId).slice(0, 20)}`;
        const lineRef = doc(db, 'orders', orderId, 'items', lineId);
        batch.set(lineRef, {
          id: lineId,
          productId: sanitizeIdSegment(item.productId),
          source: item.source,
          title: item.title.slice(0, BLUEPRINT_LIMITS.maxTitle),
          category: item.category,
          price: item.price,
          quantity: item.quantity,
          variant: (item.variant || '').slice(0, BLUEPRINT_LIMITS.maxVariant),
          imageKey: item.imageKey,
        });
      });

      try {
        await batch.commit();
      } catch (fsErr) {
        handleFirestoreError(fsErr, OperationType.WRITE, `orders/${orderId}`);
      }

      setReceipt({
        orderId,
        paymentReference: confirmData.paymentReference,
        paymentStatus: confirmData.paymentStatus,
        total: confirmData.total,
        subtotal: confirmData.subtotal,
        discount: confirmData.discount,
        deliveryFee: confirmData.deliveryFee,
        fulfillmentMethod,
        campusAddress: cleanAddress,
        itemCount: confirmData.itemCount,
      });

      setCardNumber('');
      setExpiry('');
      setCvc('');
      setUpiId('');
      await onClearCart();
      setStep('confirmed');
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('{')) {
        setError(parseFirestoreUserMessage(err));
      } else {
        setError(err instanceof Error ? err.message : 'Unable to complete checkout.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const resetAndClose = () => {
    setStep('cart');
    setError('');
    setReceipt(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#14181F]/40 backdrop-blur-[2px]">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Shopping bag and checkout"
        className="animate-drawer-in flex h-full w-full max-w-md flex-col bg-[#FFFFFF] shadow-[-20px_0_60px_-15px_rgba(20,24,31,0.3)]"
      >
        <div className="flex items-center justify-between border-b border-[#E2E2DC] px-6 py-4">
          <h2 className="font-display text-lg font-semibold text-[#14181F]">
            {step === 'cart'
              ? `Your Bag (${items.reduce((s, i) => s + i.quantity, 0)})`
              : step === 'checkout'
              ? 'Secure Checkout'
              : 'Order Confirmed'}
          </h2>
          <button
            type="button"
            aria-label="Close bag"
            onClick={resetAndClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md text-[#59616B] hover:bg-[#ECECE8] hover:text-[#14181F]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {step === 'cart' && (
            <>
              {items.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center py-20 text-center">
                  <p className="font-display text-lg font-semibold text-[#14181F]">
                    Your bag is empty
                  </p>
                  <p className="mt-2 max-w-xs text-sm text-[#59616B]">
                    Browse campus essentials or used student textbooks, stationery, and bicycles to add items here.
                  </p>
                  <button
                    type="button"
                    onClick={resetAndClose}
                    className="mt-6 rounded-lg bg-[#1B3B5F] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#132C47]"
                  >
                    Continue Shopping
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-[#ECECE8]">
                  {items.map((item) => (
                    <div key={item.id} className="flex gap-4 py-4">
                      <div className="h-20 w-24 shrink-0 overflow-hidden bg-[#ECECE8]">
                        <ProductMedia imageKey={item.imageKey} alt={item.title} className="h-full w-full" />
                      </div>
                      <div className="flex flex-1 flex-col min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-semibold text-[#14181F] line-clamp-1">
                            {item.title}
                          </h3>
                          <button
                            type="button"
                            aria-label={`Remove ${item.title}`}
                            onClick={() => onRemoveItem(item.id)}
                            className="text-[#78808A] hover:text-[#991B1B]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                        <p className="mt-0.5 text-xs text-[#78808A]">
                          {item.source === 'store' ? 'Campus Store' : 'Student Resale'}
                          {item.variant ? ` · ${item.variant}` : ''}
                        </p>
                        <div className="mt-auto flex items-center justify-between pt-2">
                          <div className="inline-flex items-center border border-[#E2E2DC]">
                            <button
                              type="button"
                              aria-label="Decrease quantity"
                              onClick={() => onUpdateQty(item.id, -1)}
                              className="inline-flex h-7 w-7 items-center justify-center text-[#14181F] hover:bg-[#ECECE8]"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="w-7 text-center font-mono text-xs tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              aria-label="Increase quantity"
                              disabled={item.source === 'resale' && item.quantity >= 1}
                              onClick={() => onUpdateQty(item.id, 1)}
                              className="inline-flex h-7 w-7 items-center justify-center text-[#14181F] hover:bg-[#ECECE8] disabled:opacity-40"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                          <span className="font-mono text-sm font-semibold tabular-nums text-[#14181F]">
                            {formatPrice(item.price * item.quantity)}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}

                  <div className="pt-5">
                    <label htmlFor="promo-code" className="text-xs font-medium text-[#59616B]">
                      Student promo code (CAMPUS10 or FINALS15)
                    </label>
                    <div className="mt-2 flex gap-2">
                      <input
                        id="promo-code"
                        type="text"
                        value={promoInput}
                        onChange={(e) => setPromoInput(e.target.value)}
                        placeholder="Enter code"
                        className="flex-1 rounded-md border border-[#E2E2DC] px-3 py-2 text-sm text-[#14181F] uppercase"
                      />
                      <button
                        type="button"
                        onClick={handleApplyPromo}
                        className="rounded-md border border-[#1B3B5F] px-4 py-2 text-xs font-medium text-[#1B3B5F] hover:bg-[#EEF2F6]"
                      >
                        Apply
                      </button>
                    </div>
                    {promoMessage && (
                      <p className="mt-1.5 text-xs text-[#59616B]">{promoMessage}</p>
                    )}
                  </div>
                </div>
              )}
            </>
          )}

          {step === 'checkout' && (
            <form id="checkout-form" onSubmit={handleCheckoutSubmit} className="space-y-5">
              {!user && (
                <div className="border border-[#E2E2DC] bg-[#F6F6F3] p-4">
                  <p className="text-sm font-medium text-[#14181F]">
                    Sign in to place your order
                  </p>
                  <p className="mt-1 text-xs text-[#59616B]">
                    Your receipt and pickup details are saved to your student account.
                  </p>
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="mt-3 rounded-md bg-[#1B3B5F] px-4 py-2 text-xs font-medium text-white hover:bg-[#132C47]"
                  >
                    Sign in with Google
                  </button>
                </div>
              )}

              <div>
                <p className="text-xs font-medium text-[#14181F]">Fulfillment</p>
                <div className="mt-2 grid grid-cols-2 gap-1 rounded-lg bg-[#ECECE8] p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setFulfillmentMethod('pickup');
                      setCampusAddress(CAMPUS_PICKUP_SPOTS[0]);
                    }}
                    className={`rounded-md py-2 text-xs font-medium transition-colors ${
                      fulfillmentMethod === 'pickup'
                        ? 'bg-[#FFFFFF] text-[#14181F] shadow-sm'
                        : 'text-[#59616B]'
                    }`}
                  >
                    Campus Pickup ($0)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFulfillmentMethod('delivery');
                      setCampusAddress(profile?.dormAddress || '');
                    }}
                    className={`rounded-md py-2 text-xs font-medium transition-colors ${
                      fulfillmentMethod === 'delivery'
                        ? 'bg-[#FFFFFF] text-[#14181F] shadow-sm'
                        : 'text-[#59616B]'
                    }`}
                  >
                    Dorm Delivery ({subtotal >= 75 ? 'Free' : '$4.99'})
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <label htmlFor="buyer-name" className="text-xs font-medium text-[#59616B]">
                    Full name
                  </label>
                  <input
                    id="buyer-name"
                    required
                    maxLength={BLUEPRINT_LIMITS.maxDisplayName}
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    placeholder="Maya Patel"
                    className="mt-1 w-full rounded-md border border-[#E2E2DC] px-3 py-2 text-sm text-[#14181F]"
                  />
                </div>
                <div>
                  <label htmlFor="buyer-phone" className="text-xs font-medium text-[#59616B]">
                    Phone number
                  </label>
                  <input
                    id="buyer-phone"
                    required
                    maxLength={BLUEPRINT_LIMITS.maxPhone}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+1 555 204 8810"
                    className="mt-1 w-full rounded-md border border-[#E2E2DC] px-3 py-2 text-sm text-[#14181F]"
                  />
                </div>
                <div>
                  <label htmlFor="campus-addr" className="text-xs font-medium text-[#59616B]">
                    {fulfillmentMethod === 'pickup'
                      ? 'Pickup spot'
                      : 'Dorm hall & room number'}
                  </label>
                  {fulfillmentMethod === 'pickup' ? (
                    <select
                      id="campus-addr"
                      value={campusAddress}
                      onChange={(e) => setCampusAddress(e.target.value)}
                      className="mt-1 w-full rounded-md border border-[#E2E2DC] bg-[#FFFFFF] px-3 py-2 text-sm text-[#14181F]"
                    >
                      {CAMPUS_PICKUP_SPOTS.map((spot) => (
                        <option key={spot} value={spot}>
                          {spot}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id="campus-addr"
                      required
                      maxLength={BLUEPRINT_LIMITS.maxAddress}
                      value={campusAddress}
                      onChange={(e) => setCampusAddress(e.target.value)}
                      placeholder="North Hall, Room 314"
                      className="mt-1 w-full rounded-md border border-[#E2E2DC] px-3 py-2 text-sm text-[#14181F]"
                    />
                  )}
                </div>
              </div>

              <div className="border-t border-[#E2E2DC] pt-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-[#14181F]">Payment method</p>
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#59616B]">
                    <Lock className="h-3 w-3" />
                    {gateway.stripeConfigured ? 'Stripe Secure' : 'Verified Test Mode'}
                  </span>
                </div>

                <div className="mt-2 grid grid-cols-3 gap-1 rounded-lg bg-[#ECECE8] p-1">
                  {(['card', 'upi', 'cod'] as PaymentMethod[]).map((method) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setPaymentMethod(method)}
                      className={`rounded-md py-2 text-xs font-medium transition-colors ${
                        paymentMethod === method
                          ? 'bg-[#FFFFFF] text-[#14181F] shadow-sm'
                          : 'text-[#59616B]'
                      }`}
                    >
                      {method === 'card' ? 'Card' : method === 'upi' ? 'UPI' : 'On Pickup'}
                    </button>
                  ))}
                </div>

                {paymentMethod === 'card' && (
                  <div className="mt-3 space-y-3">
                    <input
                      aria-label="Card number"
                      required
                      inputMode="numeric"
                      value={cardNumber}
                      onChange={(e) => setCardNumber(formatCardInput(e.target.value))}
                      placeholder="4242 4242 4242 4242"
                      className="w-full rounded-md border border-[#E2E2DC] px-3 py-2 font-mono text-sm text-[#14181F]"
                    />
                    <div className="grid grid-cols-2 gap-3">
                      <input
                        aria-label="Expiry date"
                        required
                        inputMode="numeric"
                        value={expiry}
                        onChange={(e) => setExpiry(formatExpiryInput(e.target.value))}
                        placeholder="MM/YY"
                        className="w-full rounded-md border border-[#E2E2DC] px-3 py-2 font-mono text-sm text-[#14181F]"
                      />
                      <input
                        aria-label="CVC security code"
                        required
                        inputMode="numeric"
                        maxLength={4}
                        value={cvc}
                        onChange={(e) => setCvc(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        placeholder="CVC"
                        className="w-full rounded-md border border-[#E2E2DC] px-3 py-2 font-mono text-sm text-[#14181F]"
                      />
                    </div>
                    {!gateway.stripeConfigured && (
                      <p className="text-[11px] leading-relaxed text-[#78808A]">
                        Test mode is active — no real card is charged. Enter any valid test card such as 4242 4242 4242 4242; the server validates and signs the payment session.
                      </p>
                    )}
                  </div>
                )}

                {paymentMethod === 'upi' && (
                  <div className="mt-3 space-y-2">
                    <input
                      aria-label="UPI ID"
                      required
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      placeholder="student@campusbank"
                      className="w-full rounded-md border border-[#E2E2DC] px-3 py-2 text-sm text-[#14181F]"
                    />
                    <p className="text-[11px] text-[#78808A]">
                      Verified server-side in test mode without charging your account.
                    </p>
                  </div>
                )}

                {paymentMethod === 'cod' && (
                  <p className="mt-3 text-xs leading-relaxed text-[#59616B]">
                    Pay by cash or instant transfer when inspecting your items at {campusAddress || 'your campus pickup spot'}.
                  </p>
                )}
              </div>

              {error && (
                <p className="border border-[#991B1B]/30 bg-[#991B1B]/5 px-3 py-2 text-xs text-[#991B1B]">
                  {error}
                </p>
              )}
            </form>
          )}

          {step === 'confirmed' && receipt && (
            <div className="py-4">
              <CheckCircle2 className="h-10 w-10 text-[#166534]" />
              <h3 className="mt-4 font-display text-2xl font-bold text-[#14181F]">
                Order placed successfully
              </h3>
              <p className="mt-2 text-sm text-[#59616B]">
                Your receipt is saved in your Account order history.
              </p>

              <dl className="mt-6 space-y-2.5 border-y border-[#E2E2DC] py-4 text-sm">
                <div className="flex justify-between">
                  <dt className="text-[#59616B]">Order ID</dt>
                  <dd className="font-mono text-xs text-[#14181F]">{receipt.orderId}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#59616B]">Payment ref</dt>
                  <dd className="font-mono text-xs text-[#14181F]">{receipt.paymentReference}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#59616B]">Status</dt>
                  <dd className="text-xs font-medium text-[#166534]">
                    {receipt.paymentStatus === 'verified_stripe'
                      ? 'Paid via Stripe'
                      : receipt.paymentStatus === 'verified_test'
                      ? 'Verified (Test Mode)'
                      : 'Pay on Pickup'}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#59616B]">
                    {receipt.fulfillmentMethod === 'pickup' ? 'Pickup spot' : 'Delivery to'}
                  </dt>
                  <dd className="text-right text-[#14181F]">{receipt.campusAddress}</dd>
                </div>
                <div className="flex justify-between pt-2 border-t border-[#ECECE8] font-semibold">
                  <dt className="text-[#14181F]">Total ({receipt.itemCount} items)</dt>
                  <dd className="font-mono tabular-nums text-[#14181F]">
                    {formatPrice(receipt.total)}
                  </dd>
                </div>
              </dl>

              <div className="mt-6 flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    resetAndClose();
                    onViewOrders();
                  }}
                  className="w-full rounded-lg bg-[#1B3B5F] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#132C47]"
                >
                  View Order History
                </button>
                <button
                  type="button"
                  onClick={resetAndClose}
                  className="w-full rounded-lg border border-[#E2E2DC] px-4 py-2.5 text-sm font-medium text-[#14181F] hover:border-[#1B3B5F]"
                >
                  Back to Store
                </button>
              </div>
            </div>
          )}
        </div>

        {step !== 'confirmed' && items.length > 0 && (
          <div className="border-t border-[#E2E2DC] bg-[#F6F6F3] px-6 py-4">
            <dl className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[#59616B]">
                <dt>Subtotal</dt>
                <dd className="font-mono tabular-nums">{formatPrice(subtotal)}</dd>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-[#166534]">
                  <dt>Discount ({appliedPromo})</dt>
                  <dd className="font-mono tabular-nums">-{formatPrice(discount)}</dd>
                </div>
              )}
              <div className="flex justify-between text-[#59616B]">
                <dt>{fulfillmentMethod === 'pickup' ? 'Campus pickup' : 'Dorm delivery'}</dt>
                <dd className="font-mono tabular-nums">
                  {deliveryFee === 0 ? 'Free' : formatPrice(deliveryFee)}
                </dd>
              </div>
              <div className="flex justify-between border-t border-[#E2E2DC] pt-2 text-[15px] font-semibold text-[#14181F]">
                <dt>Total</dt>
                <dd className="font-mono tabular-nums">{formatPrice(total)}</dd>
              </div>
            </dl>

            {step === 'cart' ? (
              <button
                type="button"
                onClick={() => setStep('checkout')}
                className="mt-4 w-full rounded-lg bg-[#1B3B5F] px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-[#132C47]"
              >
                Proceed to Checkout
              </button>
            ) : (
              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setStep('cart');
                    setError('');
                  }}
                  className="rounded-lg border border-[#CFCDC5] bg-[#FFFFFF] px-4 py-3 text-sm font-medium text-[#14181F] hover:border-[#1B3B5F]"
                >
                  Back
                </button>
                <button
                  type="submit"
                  form="checkout-form"
                  disabled={submitting || !user}
                  className="flex-1 rounded-lg bg-[#1B3B5F] px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-[#132C47] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting
                    ? 'Verifying...'
                    : paymentMethod === 'cod'
                    ? `Confirm Order · ${formatPrice(total)}`
                    : `Pay ${formatPrice(total)}`}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
