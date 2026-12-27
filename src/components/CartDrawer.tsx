import { useEffect, useState } from 'react';
import { CheckCircle2, Lock, MessageSquare, Minus, Plus, Trash2, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, parseFirestoreUserMessage } from '../lib/firebase';
import { ProductMedia } from './ProductMedia';
import { DEFAULT_DEMO_PROFILE, DEMO_USER_ID } from '../data/demoMarketplace';
import type { DemoOrderWithItems } from '../data/demoMarketplace';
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
  isDemo?: boolean;
  activeUserId?: string | null;
  profile: UserProfile | null;
  onSignIn: () => Promise<void>;
  onEnterDemo?: (name: string, email: string) => void;
  onUpdateQty: (itemId: string, delta: number) => void;
  onRemoveItem: (itemId: string) => void;
  onClearCart: () => Promise<void>;
  onViewOrders: () => void;
  onContactOrderSeller: (target: OrderedSellerTarget) => Promise<void>;
  onEnsureOrderChats?: (targets: OrderedSellerTarget[]) => Promise<void>;
  onPlaceDemoOrder?: (
    orderWithItems: DemoOrderWithItems,
    sellerTargets: OrderedSellerTarget[]
  ) => void;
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
  isDemo = false,
  activeUserId,
  profile,
  onSignIn,
  onEnterDemo,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onViewOrders,
  onContactOrderSeller,
  onEnsureOrderChats,
  onPlaceDemoOrder,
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

  const isSignedIn = Boolean(user || isDemo);
  const uid = user?.uid || activeUserId || (isDemo ? DEMO_USER_ID : '');
  const fulfillmentMethod: FulfillmentMethod = 'pickup';
  const campusAddress = 'Arrange in chat';

  useEffect(() => {
    if (!open) return;
    setBuyerName((prev) => prev || profile?.displayName || user?.displayName || '');
    setPhone((prev) => prev || profile?.phone || '');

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

  const deliveryFee = 0;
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

    // Prevent ordering own listing
    if (items.some((item) => item.sellerId === uid)) {
      setError('Remove your own listing from the bag before checking out.');
      return;
    }

    // Local Demo Account order flow (zero Firestore auth errors, realistic receipt + chat)
    if (isDemo) {
      const orderId = `ord_demo_${Date.now().toString().slice(-5)}`;
      const paymentReference =
        paymentMethod === 'cod'
          ? `COD-QM${Math.random().toString(36).slice(2, 7).toUpperCase()}`
          : paymentMethod === 'upi'
          ? `UPI-QM${Math.random().toString(36).slice(2, 7).toUpperCase()}`
          : `CRD-QM${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
      const paymentStatus: PaymentStatus =
        paymentMethod === 'cod' ? 'pending_pickup' : 'verified_test';
      const itemCount = items.reduce((s, i) => s + i.quantity, 0);

      const sellerTargets: OrderedSellerTarget[] = items
        .filter((i) => i.sellerId && i.sellerId !== uid)
        .map((i) => ({
          listingId: i.productId,
          title: i.title,
          price: i.price,
          imageKey: i.imageKey,
          sellerId: i.sellerId,
          sellerName: i.sellerName,
        }));

      const orderWithItems: DemoOrderWithItems = {
        order: {
          id: orderId,
          buyerId: uid,
          buyerName: cleanName,
          fulfillmentMethod,
          campusAddress: cleanAddress,
          phone: cleanPhone,
          paymentMethod,
          paymentStatus,
          paymentReference,
          promoCode: appliedPromo,
          subtotal,
          discount,
          deliveryFee,
          total,
          itemCount,
          status: 'confirmed',
          dateLabel: 'Today',
        },
        items: items.map((i, idx) => ({
          id: `dline_${Date.now()}_${idx}`,
          productId: i.productId,
          source: i.source,
          title: i.title,
          category: i.category,
          price: i.price,
          quantity: i.quantity,
          variant: i.variant,
          imageKey: i.imageKey,
          sellerId: i.sellerId,
          sellerName: i.sellerName,
        })),
      };

      onPlaceDemoOrder?.(orderWithItems, sellerTargets);
      setReceipt({
        orderId,
        paymentReference,
        paymentStatus,
        total,
        subtotal,
        discount,
        deliveryFee,
        fulfillmentMethod,
        campusAddress: cleanAddress,
        itemCount,
        sellers: sellerTargets,
      });
      setCardNumber('');
      setExpiry('');
      setCvc('');
      setUpiId('');
      await onClearCart();
      onOrderPlaced?.(sellerTargets.length);
      setStep('confirmed');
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

      const intentData = (await intentRes.json()) as {
        error?: string;
        intentId: string;
        signature: string;
      };
      if (!intentRes.ok) {
        throw new Error(intentData.error || 'Could not start checkout.');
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
        throw new Error(confirmData.error || 'Payment could not be confirmed.');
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

        // Create atomic seller notification (strictly NO phone number, NO email, NO hostel room)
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
    setReceipt(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#2B241E]/40 backdrop-blur-[2px]">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Shopping bag and checkout"
        className="animate-drawer-in flex h-full w-full max-w-md flex-col bg-[#FCF9F4] shadow-[-20px_0_50px_-15px_rgba(43,36,30,0.28)]"
      >
        <div className="flex items-center justify-between border-b border-[#DDD3C4] px-4 py-4 sm:px-6">
          <h2 className="font-display text-lg font-semibold text-[#2B241E]">
            {step === 'cart'
              ? `Your bag (${items.reduce((s, i) => s + i.quantity, 0)})`
              : step === 'checkout'
              ? 'Checkout'
              : 'Order placed'}
          </h2>
          <button
            type="button"
            aria-label="Close bag"
            onClick={resetAndClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md text-[#65594E] hover:bg-[#ECE4D7] hover:text-[#2B241E]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
          {step === 'cart' && (
            <>
              {items.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center py-20 text-center">
                  <p className="font-display text-lg font-semibold text-[#2B241E]">
                    Your bag is empty
                  </p>
                  <p className="mt-2 max-w-xs text-sm text-[#65594E]">
                    Add pre-owned campus essentials listed by fellow students.
                  </p>
                  <button
                    type="button"
                    onClick={resetAndClose}
                    className="btn-kinetic mt-6 min-h-[42px] rounded-lg bg-[#2F4A3A] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#23382C]"
                  >
                    Browse Shop
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-[#ECE4D7]">
                  {items.map((item) => (
                    <div key={item.id} className="flex gap-4 py-4">
                      <div className="h-20 w-24 shrink-0 overflow-hidden rounded-md bg-[#ECE4D7]">
                        <ProductMedia
                          imageKey={item.imageKey}
                          imageUrl={item.imageUrl}
                          alt={item.title}
                          className="h-full w-full"
                        />
                      </div>
                      <div className="flex min-w-0 flex-1 flex-col">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="line-clamp-1 text-sm font-semibold text-[#2B241E]">
                            {item.title}
                          </h3>
                          <button
                            type="button"
                            aria-label={`Remove ${item.title}`}
                            onClick={() => onRemoveItem(item.id)}
                            className="text-[#86786A] hover:text-[#8E352E]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                        <p className="mt-0.5 text-xs text-[#86786A]">
                          Seller: {item.sellerName}
                        </p>
                        <div className="mt-auto flex items-center justify-between pt-2">
                          <div className="inline-flex items-center rounded border border-[#DDD3C4]">
                            <button
                              type="button"
                              aria-label="Decrease quantity"
                              onClick={() => onUpdateQty(item.id, -1)}
                              className="inline-flex h-7 w-7 items-center justify-center text-[#2B241E] hover:bg-[#ECE4D7]"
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
                              className="inline-flex h-7 w-7 items-center justify-center text-[#2B241E] hover:bg-[#ECE4D7] disabled:opacity-40"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                          <span className="font-mono text-sm font-semibold tabular-nums text-[#2B241E]">
                            {formatPrice(item.price * item.quantity)}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}

                  <div className="pt-5">
                    <label htmlFor="promo-code" className="text-xs font-medium text-[#65594E]">
                      Got a code? Try CAMPUS10 or FINALS15
                    </label>
                    <div className="mt-2 flex gap-2">
                      <input
                        id="promo-code"
                        type="text"
                        value={promoInput}
                        onChange={(e) => setPromoInput(e.target.value)}
                        placeholder="Enter code"
                        className="flex-1 rounded-md border border-[#DDD3C4] px-3 py-2 text-sm text-[#2B241E] uppercase"
                      />
                      <button
                        type="button"
                        onClick={handleApplyPromo}
                        className="btn-ghost-kinetic rounded-md border border-[#2F4A3A] px-4 py-2 text-xs font-medium text-[#2F4A3A] hover:bg-[#E9EFEA]"
                      >
                        Apply
                      </button>
                    </div>
                    {promoMessage && (
                      <p className="mt-1.5 text-xs text-[#65594E]">{promoMessage}</p>
                    )}
                  </div>
                </div>
              )}
            </>
          )}

          {step === 'checkout' && (
            <form id="checkout-form" onSubmit={handleCheckoutSubmit} className="space-y-5">
              {!isSignedIn && (
                <div className="rounded-lg border border-[#DDD3C4] bg-[#F4EFE6] p-4">
                  <p className="text-sm font-medium text-[#2B241E]">
                    Sign in to place your order
                  </p>
                  <p className="mt-1 text-xs text-[#65594E]">
                    We notify the seller right away and open a private chat so you can decide where to meet.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={onSignIn}
                      className="btn-kinetic rounded-md bg-[#2F4A3A] px-4 py-2 text-xs font-medium text-white hover:bg-[#23382C]"
                    >
                      Sign in with Google
                    </button>
                    {onEnterDemo && (
                      <button
                        type="button"
                        onClick={() =>
                          onEnterDemo(
                            DEFAULT_DEMO_PROFILE.displayName,
                            DEFAULT_DEMO_PROFILE.campusEmail
                          )
                        }
                        className="btn-ghost-kinetic rounded-md border border-[#2F4A3A] bg-[#FCF9F4] px-4 py-2 text-xs font-medium text-[#2F4A3A] hover:bg-[#E9EFEA]"
                      >
                        Try Demo Account
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="flex items-start gap-2 rounded-lg border border-[#DDD3C4] bg-[#F4EFE6] p-3.5 text-xs leading-relaxed text-[#65594E]">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2F4A3A]" />
                <span>
                  Your phone number stays strictly private. After ordering, you and the seller decide the meetup time and spot directly inside chat.
                </span>
              </div>

              <div className="space-y-3">
                <div>
                  <label htmlFor="buyer-name" className="text-xs font-medium text-[#65594E]">
                    Your name (shown to seller)
                  </label>
                  <input
                    id="buyer-name"
                    required
                    maxLength={BLUEPRINT_LIMITS.maxDisplayName}
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    placeholder="Riya Mehta"
                    className="mt-1 w-full rounded-md border border-[#DDD3C4] px-3 py-2.5 text-sm text-[#2B241E]"
                  />
                </div>
                <div>
                  <label htmlFor="buyer-phone" className="text-xs font-medium text-[#65594E]">
                    Phone number (kept private on your receipt)
                  </label>
                  <input
                    id="buyer-phone"
                    required
                    maxLength={BLUEPRINT_LIMITS.maxPhone}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="mt-1 w-full rounded-md border border-[#DDD3C4] px-3 py-2.5 text-sm text-[#2B241E]"
                  />
                </div>
              </div>

              <div className="border-t border-[#DDD3C4] pt-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-[#2B241E]">Payment method</p>
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#65594E]">
                    <Lock className="h-3 w-3" />
                    {gateway.stripeConfigured ? 'Stripe Secure' : 'Test Mode (INR)'}
                  </span>
                </div>

                <div className="mt-2 grid grid-cols-3 gap-1 rounded-lg bg-[#ECE4D7] p-1">
                  {(['upi', 'card', 'cod'] as PaymentMethod[]).map((method) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setPaymentMethod(method)}
                      className={`rounded-md py-2 text-xs font-medium transition-colors ${
                        paymentMethod === method
                          ? 'bg-[#FCF9F4] text-[#2B241E] shadow-sm'
                          : 'text-[#65594E]'
                      }`}
                    >
                      {method === 'upi' ? 'UPI' : method === 'card' ? 'Card' : 'Pay at meetup'}
                    </button>
                  ))}
                </div>

                {paymentMethod === 'upi' && (
                  <div className="mt-3 space-y-2">
                    <input
                      aria-label="UPI ID"
                      required
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      placeholder="yourname@okaxis"
                      className="w-full rounded-md border border-[#DDD3C4] px-3 py-2 text-sm text-[#2B241E]"
                    />
                    <p className="text-[11px] text-[#86786A]">
                      Running in test mode right now — no money is deducted from your bank.
                    </p>
                  </div>
                )}

                {paymentMethod === 'card' && (
                  <div className="mt-3 space-y-3">
                    <input
                      aria-label="Card number"
                      required
                      inputMode="numeric"
                      value={cardNumber}
                      onChange={(e) => setCardNumber(formatCardInput(e.target.value))}
                      placeholder="4242 4242 4242 4242"
                      className="w-full rounded-md border border-[#DDD3C4] px-3 py-2 font-mono text-sm text-[#2B241E]"
                    />
                    <div className="grid grid-cols-2 gap-3">
                      <input
                        aria-label="Expiry date"
                        required
                        inputMode="numeric"
                        value={expiry}
                        onChange={(e) => setExpiry(formatExpiryInput(e.target.value))}
                        placeholder="MM/YY"
                        className="w-full rounded-md border border-[#DDD3C4] px-3 py-2 font-mono text-sm text-[#2B241E]"
                      />
                      <input
                        aria-label="CVC security code"
                        required
                        inputMode="numeric"
                        maxLength={4}
                        value={cvc}
                        onChange={(e) => setCvc(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        placeholder="CVV"
                        className="w-full rounded-md border border-[#DDD3C4] px-3 py-2 font-mono text-sm text-[#2B241E]"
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
                <p className="rounded border border-[#8E352E]/30 bg-[#8E352E]/5 px-3 py-2 text-xs text-[#8E352E]">
                  {error}
                </p>
              )}
            </form>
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
                  <dd className="text-xs font-medium text-[#2B5B3F]">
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
                      className="btn-kinetic flex w-full items-center justify-center gap-2 rounded-lg bg-[#2F4A3A] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#23382C]"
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
                  className="btn-ghost-kinetic w-full rounded-lg border border-[#DDD3C4] px-4 py-2.5 text-sm font-medium text-[#2B241E] hover:border-[#2F4A3A]"
                >
                  See my orders
                </button>
              </div>
            </div>
          )}
        </div>

        {step !== 'confirmed' && items.length > 0 && (
          <div className="border-t border-[#DDD3C4] bg-[#F4EFE6] px-4 py-4 sm:px-6">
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
                <dd className="text-xs font-medium text-[#2F4A3A]">Arranged in chat</dd>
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
                className="btn-kinetic mt-4 w-full rounded-lg bg-[#2F4A3A] px-5 py-3 text-sm font-medium text-white hover:bg-[#23382C]"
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
                  className="btn-ghost-kinetic rounded-lg border border-[#C7B9A5] bg-[#FCF9F4] px-4 py-3 text-sm font-medium text-[#2B241E] hover:border-[#2F4A3A]"
                >
                  Back
                </button>
                <button
                  type="submit"
                  form="checkout-form"
                  disabled={submitting || !isSignedIn}
                  className="btn-kinetic flex-1 rounded-lg bg-[#2F4A3A] px-5 py-3 text-sm font-medium text-white hover:bg-[#23382C] disabled:cursor-not-allowed disabled:opacity-50"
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
      </div>
    </div>
  );
}
