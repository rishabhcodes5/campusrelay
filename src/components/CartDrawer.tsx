import { useEffect, useState } from 'react';
import { CheckCircle2, Lock, MessageSquare, Minus, Plus, Trash2, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, parseFirestoreUserMessage } from '../lib/firebase';
import { ProductMedia } from './ProductMedia';
import { LoginView } from './LoginView';
import {
  BLUEPRINT_LIMITS,
  formatPrice,
  sanitizeIdSegment,
} from '../types/marketplace';
import type {
  CartEntry,
  FulfillmentMethod,
  ImageKey,
  PaymentMethod,
  PaymentStatus,
  UserProfile,
} from '../types/marketplace';

interface OrderedSellerTarget {
  listingId: string;
  title: string;
  price: number;
  imageKey: ImageKey;
  sellerId: string;
  sellerName: string;
}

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
  onContactOrderSeller: (target: OrderedSellerTarget) => Promise<void>;
  onEnsureOrderChats?: (targets: OrderedSellerTarget[]) => Promise<void>;
  onOrderPlaced?: (sellerCount: number) => void;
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
  sellers: OrderedSellerTarget[];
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
  onContactOrderSeller,
  onEnsureOrderChats,
  onOrderPlaced,
}: CartDrawerProps) {
  const [step, setStep] = useState<'cart' | 'checkout' | 'confirmed'>('cart');
  const [gateway, setGateway] = useState<GatewayStatus>({
    gateway: 'test',
    stripeConfigured: false,
  });
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState('');
  const [promoMessage, setPromoMessage] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi');
  const [buyerName, setBuyerName] = useState('');
  const [phone, setPhone] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [expiry, setExpiry] = useState('');
  const [cvc, setCvc] = useState('');
  const [upiId, setUpiId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState<ConfirmedReceipt | null>(null);

  const isSignedIn = Boolean(user);
  const uid = user?.uid || '';
  const fulfillmentMethod: FulfillmentMethod = 'pickup';
  const campusAddress = 'Arrange in chat';

  useEffect(() => {
    if (!open) return;
    setBuyerName((prev) => prev || profile?.displayName || user?.displayName || '');
    setPhone((prev) => prev || profile?.phone || user?.phoneNumber || '');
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
        // Keep test-mode default if status endpoint is unreachable
      });
  }, [open, user, profile]);

  if (!open) return null;

  const subtotal = Math.round(
    items.reduce((sum, item) => sum + item.price * item.quantity, 0) * 100
  ) / 100;

  let discount = 0;
  if (appliedPromo === 'CAMPUS10' && subtotal >= 500) {
    discount = Math.round(subtotal * 0.1 * 100) / 100;
  } else if (appliedPromo === 'FINALS15' && subtotal >= 1500) {
    discount = Math.round(subtotal * 0.15 * 100) / 100;
  }

  const total = Math.round(Math.max(0, subtotal - discount) * 100) / 100;

  const handleApplyPromo = () => {
    const code = promoInput.trim().toUpperCase();
    if (code === 'CAMPUS10') {
      if (subtotal < 500) {
        setPromoMessage('CAMPUS10 works on orders of ₹500 or more.');
        return;
      }
      setAppliedPromo('CAMPUS10');
      setPromoMessage('10% student discount applied.');
    } else if (code === 'FINALS15') {
      if (subtotal < 1500) {
        setPromoMessage('FINALS15 works on orders of ₹1,500 or more.');
        return;
      }
      setAppliedPromo('FINALS15');
      setPromoMessage('15% exam-week discount applied.');
    } else if (!code) {
      setAppliedPromo('');
      setPromoMessage('');
    } else {
      setAppliedPromo('');
      setPromoMessage('That code didn’t work. Try CAMPUS10 or FINALS15.');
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
    if (!isSignedIn) {
      await onSignIn();
      return;
    }

    const cleanName = buyerName.trim().slice(0, BLUEPRINT_LIMITS.maxDisplayName);
    const cleanPhone = phone.trim().slice(0, BLUEPRINT_LIMITS.maxPhone);
    const cleanAddress = campusAddress;

    if (cleanName.length < 2) {
      setError('Please enter your name for your order receipt.');
      return;
    }
    if (cleanPhone.length < 6) {
      setError('Please enter a private contact number for your receipt.');
      return;
    }
    if (items.some((item) => item.sellerId === uid)) {
      setError('Remove your own listing from the bag before checking out.');
      return;
    }

    setSubmitting(true);
    try {
      const idempotencyKey = `qm_${sanitizeIdSegment(uid)}_${Date.now()}`;
      const intentRes = await fetch('/api/payments/create-intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          buyerId: uid,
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
      const intentData = (await intentRes.json().catch(() => ({}))) as {
        error?: unknown;
        intentId: string;
        signature: string;
      };
      if (!intentRes.ok) {
        const errMsg =
          typeof intentData.error === 'string'
            ? intentData.error
            : intentData.error && typeof intentData.error === 'object' && 'message' in intentData.error
              ? String((intentData.error as { message?: unknown }).message || 'Could not start checkout.')
              : 'Could not start checkout.';
        throw new Error(errMsg);
      }

      const confirmRes = await fetch('/api/payments/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          intentId: intentData.intentId,
          signature: intentData.signature,
          buyerId: uid,
          cardNumber,
          expiry,
          cvc,
          upiId,
        }),
      });
      const confirmData = (await confirmRes.json().catch(() => ({}))) as {
        error?: unknown;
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
        const errMsg =
          typeof confirmData.error === 'string'
            ? confirmData.error
            : confirmData.error && typeof confirmData.error === 'object' && 'message' in confirmData.error
              ? String((confirmData.error as { message?: unknown }).message || 'Payment could not be confirmed.')
              : 'Payment could not be confirmed.';
        throw new Error(errMsg);
      }

      const orderId = `ord_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const batch = writeBatch(db);
      const orderRef = doc(db, 'orders', orderId);
      batch.set(orderRef, {
        id: orderId,
        buyerId: uid,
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

      const sellerTargets: OrderedSellerTarget[] = [];
      items.forEach((item, idx) => {
        const safeProductId = sanitizeIdSegment(item.productId);
        const lineId = `line_${idx + 1}_${safeProductId.slice(0, 20)}`;
        const lineRef = doc(db, 'orders', orderId, 'items', lineId);
        batch.set(lineRef, {
          id: lineId,
          productId: safeProductId,
          source: item.source,
          title: item.title.slice(0, BLUEPRINT_LIMITS.maxTitle),
          category: item.category,
          price: item.price,
          quantity: item.quantity,
          variant: (item.variant || '').slice(0, BLUEPRINT_LIMITS.maxVariant),
          imageKey: item.imageKey,
          sellerId: item.sellerId,
          sellerName: item.sellerName.slice(0, BLUEPRINT_LIMITS.maxDisplayName),
        });

        const isSampleListing = safeProductId.startsWith('sample-');
        if (item.source === 'resale' && item.sellerId && item.sellerId !== uid && !isSampleListing) {
          const notifId = `ntf_${Date.now()}_${idx + 1}_${Math.random().toString(36).slice(2, 6)}`;
          const lineTotal = Math.round(item.price * item.quantity * 100) / 100;
          const notifMessage = `${cleanName} ordered your ${item.title} (${formatPrice(lineTotal)}). Open chat to decide where to meet on campus.`.slice(
            0,
            300
          );
          batch.set(doc(db, 'notifications', notifId), {
            id: notifId,
            recipientId: item.sellerId,
            senderId: uid,
            senderName: cleanName,
            type: 'new_order',
            orderId,
            listingId: safeProductId,
            listingTitle: item.title.slice(0, BLUEPRINT_LIMITS.maxTitle),
            listingImageKey: item.imageKey,
            amount: lineTotal,
            message: notifMessage,
            read: false,
            createdAt: serverTimestamp(),
          });

          sellerTargets.push({
            listingId: safeProductId,
            title: item.title,
            price: item.price,
            imageKey: item.imageKey,
            sellerId: item.sellerId,
            sellerName: item.sellerName,
          });
        }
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
        sellers: sellerTargets,
      });
      setCardNumber('');
      setExpiry('');
      setCvc('');
      setUpiId('');

      if (sellerTargets.length > 0 && onEnsureOrderChats) {
        void onEnsureOrderChats(sellerTargets);
      }

      await onClearCart();
      onOrderPlaced?.(sellerTargets.length);
      setStep('confirmed');
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('{')) {
        setError(parseFirestoreUserMessage(err));
      } else {
        setError(err instanceof Error ? err.message : 'Unable to finish checkout.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const resetAndClose = () => {
    setStep('cart');
    setError('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#2B241E]/45 backdrop-blur-[3px]"
      onClick={resetAndClose}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Shopping bag and checkout"
        onClick={(e) => e.stopPropagation()}
        className="animate-drawer-in flex h-full w-full max-w-lg flex-col border-l border-[#DDD3C4] bg-[#FCF9F4] shadow-[-24px_0_60px_-24px_rgba(43,36,30,0.35)]"
      >
        <div className="flex items-center justify-between border-b border-[#DDD3C4] px-5 py-4 sm:px-6">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.12em] text-[#8C6A43] uppercase">
              {step === 'cart' ? '01 · Bag' : step === 'checkout' ? '02 · Checkout' : '03 · Receipt'}
            </p>
            <h2 className="mt-0.5 font-display text-lg font-semibold text-[#2B241E]">
              {step === 'cart'
                ? 'Your Bag'
                : step === 'checkout'
                ? 'Complete Order'
                : 'Order Confirmed'}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close bag"
            onClick={resetAndClose}
            className="btn-ghost-kinetic inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#DDD3C4] bg-[#FCF9F4] text-[#2B241E]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          {step === 'cart' && items.length === 0 && (
            <div className="py-16 text-center">
              <p className="font-display text-xl font-semibold text-[#2B241E]">
                Your bag is empty
              </p>
              <p className="mx-auto mt-2 max-w-xs text-sm text-[#65594E]">
                Add textbooks, clothing, bikes, or dorm essentials from Shop to reserve or check out.
              </p>
            </div>
          )}

          {step === 'cart' && items.length > 0 && (
            <div className="space-y-6">
              <ul className="divide-y divide-[#ECE4D7] rounded-2xl border border-[#DDD3C4] bg-[#F4EFE6]/55">
                {items.map((item) => (
                  <li key={item.id} className="flex gap-4 p-4">
                    <div className="h-20 w-24 shrink-0 overflow-hidden rounded-xl border border-[#DDD3C4] bg-[#ECE4D7]">
                      <ProductMedia
                        imageKey={item.imageKey}
                        imageUrl={item.imageUrl}
                        alt={item.title}
                        className="h-full w-full"
                      />
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col">
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate font-display text-sm font-semibold text-[#2B241E]">
                          {item.title}
                        </p>
                        <button
                          type="button"
                          aria-label={`Remove ${item.title}`}
                          onClick={() => onRemoveItem(item.id)}
                          className="text-[#86786A] hover:text-[#8E352E]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      <p className="mt-0.5 text-xs text-[#65594E]">
                        Seller: {item.sellerName}
                      </p>
                      <div className="mt-auto flex items-center justify-between pt-3">
                        <div className="inline-flex items-center rounded-xl border border-[#DDD3C4] bg-[#FCF9F4]">
                          <button
                            type="button"
                            aria-label="Decrease quantity"
                            onClick={() => onUpdateQty(item.id, -1)}
                            className="inline-flex h-8 w-8 items-center justify-center text-[#65594E] hover:text-[#2B241E]"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="min-w-[24px] text-center font-mono text-xs font-semibold tabular-nums text-[#2B241E]">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            aria-label="Increase quantity"
                            onClick={() => onUpdateQty(item.id, 1)}
                            className="inline-flex h-8 w-8 items-center justify-center text-[#65594E] hover:text-[#2B241E]"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <span className="font-mono text-sm font-semibold tabular-nums text-[#2B241E]">
                          {formatPrice(item.price * item.quantity)}
                        </span>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="rounded-2xl border border-[#DDD3C4] bg-[#F4EFE6]/80 p-4">
                <p className="text-xs font-semibold text-[#2B241E]">Student promo code</p>
                <div className="mt-2 flex gap-2">
                  <input
                    type="text"
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value)}
                    placeholder="CAMPUS10 or FINALS15"
                    className="min-w-0 flex-1 rounded-xl border border-[#DDD3C4] bg-[#FCF9F4] px-3.5 py-2 font-mono text-xs uppercase text-[#2B241E]"
                  />
                  <button
                    type="button"
                    onClick={handleApplyPromo}
                    className="btn-ghost-kinetic rounded-xl border border-[#DDD3C4] bg-[#FCF9F4] px-4 py-2 text-xs font-semibold text-[#2B241E] hover:border-[#2F4A3A]"
                  >
                    Apply
                  </button>
                </div>
                {promoMessage && (
                  <p className="mt-2 text-xs text-[#2F4A3A]">{promoMessage}</p>
                )}
              </div>
            </div>
          )}

          {step === 'checkout' && (
            <div className="space-y-5">
              {!isSignedIn && (
                <LoginView compact onGoogleSignIn={onSignIn} />
              )}

              <form id="checkout-form" onSubmit={handleCheckoutSubmit} className="space-y-5">

              <div className="space-y-3 rounded-2xl border border-[#DDD3C4] bg-[#F4EFE6]/65 p-4">
                <p className="text-xs font-semibold tracking-[0.08em] text-[#86786A] uppercase">
                  Receipt Details
                </p>
                <div>
                  <label htmlFor="chk-name" className="text-xs font-semibold text-[#2B241E]">
                    Your name *
                  </label>
                  <input
                    id="chk-name"
                    required
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    placeholder="Aarav Sharma"
                    className="mt-1 w-full rounded-xl border border-[#DDD3C4] bg-[#FCF9F4] px-3.5 py-2.5 text-sm text-[#2B241E]"
                  />
                </div>
                <div>
                  <label htmlFor="chk-phone" className="text-xs font-semibold text-[#2B241E]">
                    Private phone (for order record only) *
                  </label>
                  <input
                    id="chk-phone"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="mt-1 w-full rounded-xl border border-[#DDD3C4] bg-[#FCF9F4] px-3.5 py-2.5 text-sm text-[#2B241E]"
                  />
                  <p className="mt-1.5 flex items-center gap-1 text-[11px] text-[#86786A]">
                    <Lock className="h-3 w-3 shrink-0" />
                    <span>Never shared with sellers. Meetup happens in chat.</span>
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-[#DDD3C4] bg-[#F4EFE6]/65 p-4">
                <p className="text-xs font-semibold tracking-[0.08em] text-[#86786A] uppercase">
                  Payment Method
                </p>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'upi', label: 'UPI' },
                      { id: 'card', label: 'Card' },
                      { id: 'cod', label: 'At Meetup' },
                    ] as const
                  ).map((method) => (
                    <button
                      key={method.id}
                      type="button"
                      onClick={() => setPaymentMethod(method.id)}
                      className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                        paymentMethod === method.id
                          ? 'border-[#2F4A3A] bg-[#2F4A3A] text-[#FCF9F4]'
                          : 'border-[#DDD3C4] bg-[#FCF9F4] text-[#2B241E]'
                      }`}
                    >
                      {method.label}
                    </button>
                  ))}
                </div>

                {paymentMethod === 'upi' && (
                  <div className="mt-3">
                    <input
                      aria-label="UPI ID"
                      required
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      placeholder="yourname@okaxis"
                      className="w-full rounded-xl border border-[#DDD3C4] bg-[#FCF9F4] px-3.5 py-2.5 font-mono text-sm text-[#2B241E]"
                    />
                  </div>
                )}

                {paymentMethod === 'card' && (
                  <div className="mt-3 space-y-2.5">
                    <input
                      aria-label="Card number"
                      required
                      inputMode="numeric"
                      value={cardNumber}
                      onChange={(e) => setCardNumber(formatCardInput(e.target.value))}
                      placeholder="4242 4242 4242 4242"
                      className="w-full rounded-xl border border-[#DDD3C4] bg-[#FCF9F4] px-3.5 py-2.5 font-mono text-sm text-[#2B241E]"
                    />
                    <div className="grid grid-cols-2 gap-3">
                      <input
                        aria-label="Expiry date"
                        required
                        inputMode="numeric"
                        value={expiry}
                        onChange={(e) => setExpiry(formatExpiryInput(e.target.value))}
                        placeholder="MM/YY"
                        className="w-full rounded-xl border border-[#DDD3C4] bg-[#FCF9F4] px-3.5 py-2.5 font-mono text-sm text-[#2B241E]"
                      />
                      <input
                        aria-label="CVC security code"
                        required
                        inputMode="numeric"
                        maxLength={4}
                        value={cvc}
                        onChange={(e) => setCvc(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        placeholder="CVV"
                        className="w-full rounded-xl border border-[#DDD3C4] bg-[#FCF9F4] px-3.5 py-2.5 font-mono text-sm text-[#2B241E]"
                      />
                    </div>
                    {!gateway.stripeConfigured && (
                      <p className="text-[11px] leading-relaxed text-[#86786A]">
                        Test mode is active — no real card is charged. Try 4242 4242 4242 4242 to test the flow.
                      </p>
                    )}
                  </div>
                )}

                {paymentMethod === 'cod' && (
                  <p className="mt-3 text-xs leading-relaxed text-[#65594E]">
                    Pay cash or UPI after inspecting the item in person at your agreed campus meetup spot.
                  </p>
                )}
              </div>

              {error && (
                <p className="rounded-xl border border-[#8E352E]/30 bg-[#8E352E]/5 px-3.5 py-2.5 text-xs text-[#8E352E]">
                  {error}
                </p>
              )}
              </form>
            </div>
          )}

          {step === 'confirmed' && receipt && (
            <div className="py-4">
              <CheckCircle2 className="h-10 w-10 text-[#2B5B3F]" />
              <h3 className="mt-4 font-display text-2xl font-semibold text-[#2B241E]">
                Order placed & seller notified.
              </h3>
              <p className="mt-2 text-sm text-[#65594E]">
                The seller has received an alert in their Account. Message them right in chat to decide where and when to meet for the exchange.
              </p>

              <dl className="mt-6 space-y-2.5 border-y border-[#DDD3C4] py-4 text-sm">
                <div className="flex justify-between">
                  <dt className="text-[#65594E]">Order ID</dt>
                  <dd className="font-mono text-xs text-[#2B241E]">{receipt.orderId}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#65594E]">Payment ref</dt>
                  <dd className="font-mono text-xs text-[#2B241E]">{receipt.paymentReference}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#65594E]">Status</dt>
                  <dd className="text-xs font-semibold text-[#2B5B3F]">
                    {receipt.paymentStatus === 'verified_stripe'
                      ? 'Paid via Stripe'
                      : receipt.paymentStatus === 'verified_test'
                      ? 'Confirmed (Test Mode)'
                      : 'Pay at meetup'}
                  </dd>
                </div>
                <div className="flex justify-between border-t border-[#ECE4D7] pt-2 font-semibold">
                  <dt className="text-[#2B241E]">Total ({receipt.itemCount} items)</dt>
                  <dd className="font-mono tabular-nums text-[#2B241E]">
                    {formatPrice(receipt.total)}
                  </dd>
                </div>
              </dl>

              {receipt.sellers.length > 0 && (
                <div className="mt-5 space-y-2">
                  <p className="text-xs font-semibold text-[#2B241E]">Arrange campus meetup</p>
                  {receipt.sellers.map((target) => (
                    <button
                      key={`${target.listingId}-${target.sellerId}`}
                      type="button"
                      onClick={() => {
                        resetAndClose();
                        void onContactOrderSeller(target);
                      }}
                      className="btn-kinetic flex w-full items-center justify-center gap-2 rounded-xl bg-[#2F4A3A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#23382C]"
                    >
                      <MessageSquare className="h-4 w-4" />
                      Chat with {target.sellerName} ({target.title})
                    </button>
                  ))}
                </div>
              )}

              <div className="mt-4 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => {
                    resetAndClose();
                    onViewOrders();
                  }}
                  className="btn-ghost-kinetic w-full rounded-xl border border-[#DDD3C4] px-4 py-2.5 text-sm font-semibold text-[#2B241E] hover:border-[#2F4A3A]"
                >
                  See my orders
                </button>
              </div>
            </div>
          )}
        </div>

        {step !== 'confirmed' && items.length > 0 && (
          <div className="pb-safe border-t border-[#DDD3C4] bg-[#F4EFE6] px-5 pt-4 sm:px-6 sm:pb-5">
            <dl className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[#65594E]">
                <dt>Subtotal</dt>
                <dd className="font-mono tabular-nums">{formatPrice(subtotal)}</dd>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-[#2B5B3F]">
                  <dt>Discount ({appliedPromo})</dt>
                  <dd className="font-mono tabular-nums">-{formatPrice(discount)}</dd>
                </div>
              )}
              <div className="flex justify-between text-[#65594E]">
                <dt>Handover</dt>
                <dd className="text-xs font-semibold text-[#2F4A3A]">Arranged in chat</dd>
              </div>
              <div className="flex justify-between border-t border-[#DDD3C4] pt-2 text-[15px] font-semibold text-[#2B241E]">
                <dt>Total</dt>
                <dd className="font-mono tabular-nums">{formatPrice(total)}</dd>
              </div>
            </dl>

            {step === 'cart' ? (
              <button
                type="button"
                onClick={() => setStep('checkout')}
                className="btn-kinetic mt-4 w-full rounded-xl bg-[#2F4A3A] px-5 py-3 text-sm font-semibold text-white hover:bg-[#23382C]"
              >
                Go to checkout
              </button>
            ) : (
              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setStep('cart');
                    setError('');
                  }}
                  className="btn-ghost-kinetic rounded-xl border border-[#C7B9A5] bg-[#FCF9F4] px-4 py-3 text-sm font-semibold text-[#2B241E] hover:border-[#2F4A3A]"
                >
                  Back
                </button>
                <button
                  type="submit"
                  form="checkout-form"
                  disabled={submitting || !isSignedIn}
                  className="btn-kinetic flex-1 rounded-xl bg-[#2F4A3A] px-5 py-3 text-sm font-semibold text-white hover:bg-[#23382C] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting
                    ? 'Processing...'
                    : paymentMethod === 'cod'
                    ? `Place order · ${formatPrice(total)}`
                    : `Pay ${formatPrice(total)}`}
                </button>
              </div>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
