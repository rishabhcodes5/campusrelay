import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Bell,
  Heart,
  LogOut,
  Mail,
  MessageSquare,
  Package,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import { sendEmailVerification } from 'firebase/auth';
import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, parseFirestoreUserMessage } from '../lib/firebase';
import { ProductMedia } from './ProductMedia';
import { LoginView } from './LoginView';
import {
  BLUEPRINT_LIMITS,
  CATEGORY_LABELS,
  formatPrice,
} from '../types/marketplace';
import type {
  CatalogItem,
  ListingStatus,
  NotificationRecord,
  OrderLineItem,
  OrderRecord,
  StudentListing,
  UserProfile,
} from '../types/marketplace';

interface AccountViewProps {
  user: User | null;
  profile: UserProfile | null;
  myListings: StudentListing[];
  wishlistedItems: CatalogItem[];
  notifications: NotificationRecord[];
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onProfileSaved: (next: UserProfile) => void;
  onUpdateListingStatus: (listingId: string, status: ListingStatus) => Promise<void>;
  onDeleteListing: (listingId: string) => Promise<void>;
  onToggleSave: (itemId: string) => void;
  onOpenProduct: (item: CatalogItem) => void;
  onMarkNotificationRead: (notifId: string) => Promise<void>;
  onDeleteNotification: (notifId: string) => Promise<void>;
  onOpenNotificationChat: (notif: NotificationRecord) => Promise<void>;
  onContactOrderSeller: (line: OrderLineItem) => Promise<void>;
  onGoSell: () => void;
  onGoShop: () => void;
}

export function AccountView({
  user,
  profile,
  myListings,
  wishlistedItems,
  notifications,
  onSignIn,
  onSignOut,
  onProfileSaved,
  onUpdateListingStatus,
  onDeleteListing,
  onToggleSave,
  onOpenProduct,
  onMarkNotificationRead,
  onDeleteNotification,
  onOpenNotificationChat,
  onContactOrderSeller,
  onGoSell,
  onGoShop,
}: AccountViewProps) {
  const unreadNotifCount = notifications.filter((n) => !n.read).length;
  const [tab, setTab] = useState<'notifications' | 'listings' | 'orders' | 'sales' | 'wishlist' | 'profile'>(
    unreadNotifCount > 0 ? 'notifications' : 'listings'
  );
  const [orders, setOrders] = useState<(OrderRecord & { dateLabel?: string })[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [orderItemsMap, setOrderItemsMap] = useState<Record<string, OrderLineItem[]>>({});
  const [displayName, setDisplayName] = useState('');
  const [major, setMajor] = useState('');
  const [campusYear, setCampusYear] = useState('');
  const [collegeName, setCollegeName] = useState('');
  const [phone, setPhone] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState('');
  const [emailVerifiedState, setEmailVerifiedState] = useState(false);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyNotice, setVerifyNotice] = useState('');
  const [verifyCooldown, setVerifyCooldown] = useState(0);

  useEffect(() => {
    setDisplayName(profile?.displayName || user?.displayName || '');
    setMajor(profile?.major || '');
    setCampusYear(profile?.campusYear || '');
    setCollegeName(profile?.collegeName || '');
    setPhone(profile?.phone || user?.phoneNumber || '');
    setEmailVerifiedState(Boolean(user?.emailVerified));
  }, [profile, user]);

  useEffect(() => {
    if (verifyCooldown <= 0) return;
    const t = window.setTimeout(() => setVerifyCooldown((prev) => Math.max(0, prev - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [verifyCooldown]);

  const handleResendVerification = async () => {
    if (!user) return;
    setVerifyBusy(true);
    setVerifyNotice('');
    try {
      await sendEmailVerification(user);
      setVerifyCooldown(45);
      setVerifyNotice(`Verification link sent to ${user.email}. Check your inbox and spam folder.`);
    } catch {
      setVerifyNotice('Could not send right now. Please wait a moment and try again.');
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleCheckVerification = async () => {
    if (!user) return;
    setVerifyBusy(true);
    setVerifyNotice('');
    try {
      await user.reload();
      if (user.emailVerified) {
        setEmailVerifiedState(true);
        setVerifyNotice('Email verified.');
      } else {
        setVerifyNotice('Not verified yet. Open the link in your email inbox, then check again.');
      }
    } catch {
      setVerifyNotice('Could not refresh status right now. Please try again.');
    } finally {
      setVerifyBusy(false);
    }
  };

  useEffect(() => {
    if (!user) {
      setOrders([]);
      return;
    }
    setOrdersLoading(true);
    const q = query(
      collection(db, 'orders'),
      where('buyerId', '==', user.uid),
      limit(30)
    );
    getDocs(q)
      .then((snap) => {
        const rows = snap.docs.map((d) => d.data() as OrderRecord);
        rows.sort((a, b) => {
          const at = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
          const bt = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
          return bt - at;
        });
        setOrders(rows);
      })
      .catch((err) => {
        console.error('Orders load error:', err);
        setOrders([]);
      })
      .finally(() => {
        setOrdersLoading(false);
      });
  }, [user]);

  const toggleOrderItems = async (orderId: string) => {
    if (expandedOrderId === orderId) {
      setExpandedOrderId(null);
      return;
    }
    setExpandedOrderId(orderId);
    if (orderItemsMap[orderId]) return;
    const path = `orders/${orderId}/items`;
    try {
      const snap = await getDocs(query(collection(db, path), limit(30)));
      const lines = snap.docs.map((d) => d.data() as OrderLineItem);
      setOrderItemsMap((prev) => ({ ...prev, [orderId]: lines }));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const cleanName = displayName.trim().slice(0, BLUEPRINT_LIMITS.maxDisplayName);
    const cleanMajor = major.trim().slice(0, 80);
    const cleanYear = campusYear.trim().slice(0, 32);
    const cleanCollege = collegeName.trim().slice(0, BLUEPRINT_LIMITS.maxCollegeName);
    if (!cleanName || !cleanMajor || !cleanYear || !cleanCollege) {
      setProfileNotice('Please fill in Name, Department, Year, and College name.');
      return;
    }
    setSavingProfile(true);
    setProfileNotice('');
    const uid = user.uid;
    const campusEmail = (user.email || '').slice(0, 160);
    const payload: UserProfile = {
      uid,
      displayName: cleanName,
      campusEmail,
      major: cleanMajor,
      campusYear: cleanYear,
      collegeName: cleanCollege,
      phone: phone.trim().slice(0, BLUEPRINT_LIMITS.maxPhone),
      dormAddress: '',
    };
    try {
      await setDoc(doc(db, 'users', uid), {
        ...payload,
        createdAt: profile?.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      onProfileSaved(payload);
      setProfileNotice('Saved.');
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
      } catch (wrapped) {
        setProfileNotice(parseFirestoreUserMessage(wrapped));
      }
    } finally {
      setSavingProfile(false);
    }
  };

  if (!user) {
    return <LoginView onGoogleSignIn={onSignIn} onProfileSaved={onProfileSaved} />;
  }

  const totalSpent = orders.reduce((sum, o) => sum + (o.total || 0), 0);
  const salesList: Array<{
    id: string;
    orderId: string;
    dateLabel: string;
    listingTitle: string;
    listingImageKey: CatalogItem['imageKey'];
    buyerName: string;
    status: string;
    paymentStatus: string;
    amount: number;
  }> = [];
  const activeCount = myListings.filter((l) => l.status !== 'sold').length;
  const soldCount = myListings.filter((l) => l.status === 'sold').length;
  const displayEmail = user.email || user.phoneNumber || profile?.campusEmail || profile?.phone || '';

  return (
    <section className="animate-view-switch mx-auto max-w-6xl px-4 py-7 sm:px-6 sm:py-12 lg:px-8">
      {/* Header Card */}
      <div className="editorial-card p-6 sm:p-8">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#ECE4D7] pb-6">
          <div>
            <p className="text-xs font-semibold tracking-[0.14em] text-[#8C6A43] uppercase">
              Student Account
            </p>
            <h1 className="mt-1.5 font-display text-3xl font-semibold tracking-tight text-[#2B241E]">
              {profile?.displayName || user.displayName || 'Student'}
            </h1>
            <p className="mt-1 text-sm text-[#65594E]">
              {displayEmail}
              {profile?.collegeName ? ` · ${profile.collegeName}` : ''}
              {profile?.major ? ` · ${profile.major}` : ''}
              {profile?.campusYear ? `, ${profile.campusYear}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="btn-ghost-kinetic inline-flex items-center gap-2 rounded-xl border border-[#DDD3C4] bg-[#FCF9F4] px-4 py-2 text-xs font-semibold text-[#2B241E] hover:border-[#2F4A3A]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>

        {!emailVerifiedState && user.email && user.providerData.some((p) => p.providerId === 'password') && (
          <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-[#E0CEAF] bg-[#F8F1E3] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#8C6A43]" />
              <div>
                <p className="text-sm font-semibold text-[#2B241E]">Verify your email address</p>
                <p className="mt-0.5 text-xs text-[#65594E]">
                  Open the verification link sent to <span className="font-medium text-[#2B241E]">{user.email}</span> (check Spam too).
                </p>
                {verifyNotice && (
                  <p className="mt-1.5 text-xs font-medium text-[#2F4A3A]">{verifyNotice}</p>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={verifyBusy}
                onClick={() => void handleCheckVerification()}
                className="btn-kinetic min-h-[40px] rounded-xl bg-[#2F4A3A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#23382C] disabled:opacity-60"
              >
                I’ve verified
              </button>
              <button
                type="button"
                disabled={verifyBusy || verifyCooldown > 0}
                onClick={() => void handleResendVerification()}
                className="btn-ghost-kinetic min-h-[40px] rounded-xl border border-[#C7B9A5] bg-[#FCF9F4] px-3.5 py-2 text-xs font-semibold text-[#2B241E] hover:border-[#2F4A3A] disabled:opacity-60"
              >
                {verifyCooldown > 0 ? `Resend in ${verifyCooldown}s` : 'Resend email'}
              </button>
            </div>
          </div>
        )}

        {/* 3-Column Metric Bar */}
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => setTab('orders')}
            className="rounded-2xl border border-[#ECE4D7] bg-[#F4EFE6]/75 p-4 text-left transition-colors hover:border-[#C7B9A5]"
          >
            <div className="flex items-center justify-between text-[#86786A]">
              <span className="text-xs font-semibold">Purchases</span>
              <ShoppingBag className="h-4 w-4 text-[#2F4A3A]" />
            </div>
            <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#2B241E]">
              {orders.length}
            </p>
            <p className="mt-0.5 text-xs text-[#65594E] tabular-nums">
              Total spent {formatPrice(totalSpent)}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setTab('listings')}
            className="rounded-2xl border border-[#ECE4D7] bg-[#F4EFE6]/75 p-4 text-left transition-colors hover:border-[#C7B9A5]"
          >
            <div className="flex items-center justify-between text-[#86786A]">
              <span className="text-xs font-semibold">My Listings</span>
              <Package className="h-4 w-4 text-[#8C6A43]" />
            </div>
            <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#2B241E]">
              {myListings.length}
            </p>
            <p className="mt-0.5 text-xs text-[#65594E] tabular-nums">
              {activeCount} available · {soldCount} sold
            </p>
          </button>

          <button
            type="button"
            onClick={() => setTab('wishlist')}
            className="rounded-2xl border border-[#ECE4D7] bg-[#F4EFE6]/75 p-4 text-left transition-colors hover:border-[#C7B9A5]"
          >
            <div className="flex items-center justify-between text-[#86786A]">
              <span className="text-xs font-semibold">Wishlist</span>
              <Heart className="h-4 w-4 text-[#8E352E]" />
            </div>
            <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#2B241E]">
              {wishlistedItems.length}
            </p>
            <p className="mt-0.5 text-xs text-[#65594E]">Saved for later</p>
          </button>
        </div>
      </div>

      {/* Tab Rail */}
      <div className="no-scrollbar mt-6 flex items-center gap-1.5 overflow-x-auto rounded-2xl border border-[#DDD3C4]/85 bg-[#ECE4D7]/90 p-1.5">
        {(
          [
            {
              id: 'notifications',
              label:
                unreadNotifCount > 0
                  ? `Order alerts (${unreadNotifCount})`
                  : `Order alerts (${notifications.length})`,
            },
            { id: 'listings', label: `My listings (${myListings.length})` },
            { id: 'orders', label: `Purchases (${orders.length})` },
            { id: 'sales', label: `Sales (${salesList.length})` },
            { id: 'wishlist', label: `Wishlist (${wishlistedItems.length})` },
            { id: 'profile', label: 'Details' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`btn-tab-pill shrink-0 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-semibold ${
              tab === item.id
                ? 'is-active bg-[#2F4A3A] text-[#FCF9F4] shadow-sm'
                : 'text-[#65594E] hover:text-[#2B241E]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* 1. Seller Order Notifications */}
      {tab === 'notifications' && (
        <div key="notifications" className="animate-tab-panel mt-6">
          {notifications.length === 0 ? (
            <div className="editorial-card px-6 py-14 text-center">
              <Bell className="mx-auto h-8 w-8 text-[#86786A]" />
              <p className="mt-3 font-display text-lg font-semibold text-[#2B241E]">
                No order alerts yet
              </p>
              <p className="mt-1 text-sm text-[#65594E]">
                New orders appear here so you can coordinate the handover directly in chat.
              </p>
            </div>
          ) : (
            <div className="editorial-card divide-y divide-[#DDD3C4] overflow-hidden">
              {notifications.map((notif) => (
                <div
                  key={notif.id}
                  className={`flex flex-wrap items-center justify-between gap-4 p-5 ${
                    notif.read ? 'bg-[#FCF9F4]' : 'bg-[#E9EFEA]/55'
                  }`}
                >
                  <div className="flex min-w-0 items-start gap-4">
                    <div className="h-14 w-16 shrink-0 overflow-hidden rounded-xl border border-[#DDD3C4] bg-[#ECE4D7]">
                      <ProductMedia
                        imageKey={notif.listingImageKey}
                        alt={notif.listingTitle}
                        className="h-full w-full"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#2B241E]">
                        {!notif.read && (
                          <span className="mr-2 font-mono text-[11px] font-semibold text-[#2F4A3A] uppercase">
                            New order ·
                          </span>
                        )}
                        {notif.listingTitle} ·{' '}
                        <span className="font-mono tabular-nums">
                          {formatPrice(notif.amount)}
                        </span>
                      </p>
                      <p className="mt-1 text-sm text-[#65594E]">{notif.message}</p>
                      <p className="mt-1 text-[11px] text-[#86786A]">
                        Order {notif.orderId} · Contact details stay private
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void onOpenNotificationChat(notif)}
                      className="btn-kinetic inline-flex items-center gap-1.5 rounded-xl bg-[#2F4A3A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#23382C]"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      Chat with buyer
                    </button>
                    {!notif.read && (
                      <button
                        type="button"
                        onClick={() => void onMarkNotificationRead(notif.id)}
                        className="btn-ghost-kinetic rounded-xl border border-[#DDD3C4] bg-[#FCF9F4] px-3 py-2 text-xs font-medium text-[#2B241E] hover:border-[#2F4A3A]"
                      >
                        Mark read
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label="Dismiss notification"
                      onClick={() => void onDeleteNotification(notif.id)}
                      className="btn-ghost-kinetic inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#DDD3C4] text-[#86786A] hover:border-[#8E352E] hover:text-[#8E352E]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 2. My Listings */}
      {tab === 'listings' && (
        <div key="listings" className="animate-tab-panel mt-6">
          {myListings.length === 0 ? (
            <div className="editorial-card px-6 py-14 text-center">
              <p className="font-display text-lg font-semibold text-[#2B241E]">
                No active listings
              </p>
              <p className="mt-1 text-sm text-[#65594E]">
                Publish pre-owned books, electronics, apparel, or gear for students on campus.
              </p>
              <button
                type="button"
                onClick={onGoSell}
                className="btn-kinetic mt-5 rounded-xl bg-[#2F4A3A] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#23382C]"
              >
                List an item
              </button>
            </div>
          ) : (
            <div className="editorial-card divide-y divide-[#DDD3C4] overflow-hidden">
              {myListings.map((lst) => {
                const isSold = lst.status === 'sold';
                return (
                  <div
                    key={lst.id}
                    className="flex flex-wrap items-center justify-between gap-4 p-5"
                  >
                    <div className="flex min-w-0 items-center gap-4">
                      <div className="h-14 w-16 shrink-0 overflow-hidden rounded-xl border border-[#DDD3C4] bg-[#ECE4D7]">
                        <ProductMedia
                          imageKey={lst.imageKey}
                          imageUrl={lst.imageUrls?.[0]}
                          alt={lst.title}
                          className="h-full w-full"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs text-[#65594E]">
                          {CATEGORY_LABELS[lst.category]} · {lst.condition}
                        </p>
                        <p className="mt-0.5 truncate font-display text-base font-semibold text-[#2B241E]">
                          {lst.title}
                        </p>
                        <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[#2B241E]">
                          {formatPrice(lst.price)}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <div
                        role="group"
                        aria-label={`Availability status for ${lst.title}`}
                        className="inline-flex items-center rounded-xl border border-[#DDD3C4] bg-[#F4EFE6] p-1"
                      >
                        <button
                          type="button"
                          onClick={() => void onUpdateListingStatus(lst.id, 'available')}
                          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                            !isSold
                              ? 'bg-[#2B5B3F] text-white shadow-sm'
                              : 'text-[#65594E] hover:text-[#2B241E]'
                          }`}
                        >
                          Available
                        </button>
                        <button
                          type="button"
                          onClick={() => void onUpdateListingStatus(lst.id, 'sold')}
                          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                            isSold
                              ? 'bg-[#8E352E] text-white shadow-sm'
                              : 'text-[#65594E] hover:text-[#2B241E]'
                          }`}
                        >
                          Sold
                        </button>
                      </div>

                      <button
                        type="button"
                        aria-label={`Delete ${lst.title}`}
                        onClick={() => void onDeleteListing(lst.id)}
                        className="btn-ghost-kinetic inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#DDD3C4] text-[#8E352E] hover:border-[#8E352E]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 3. Orders Placed */}
      {tab === 'orders' && (
        <div key="orders" className="animate-tab-panel mt-6">
          {ordersLoading ? (
            <div className="editorial-card px-6 py-12 text-center text-sm text-[#65594E]">
              Loading orders...
            </div>
          ) : orders.length === 0 ? (
            <div className="editorial-card px-6 py-14 text-center">
              <p className="font-display text-lg font-semibold text-[#2B241E]">
                No purchases yet
              </p>
              <p className="mt-1 text-sm text-[#65594E]">
                Completed orders appear here with quick access to seller chat.
              </p>
            </div>
          ) : (
            <div className="editorial-card divide-y divide-[#DDD3C4] overflow-hidden">
              {orders.map((order) => {
                const expanded = expandedOrderId === order.id;
                const lineItems = orderItemsMap[order.id] || [];
                return (
                  <div key={order.id} className="p-5">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <p className="font-mono text-xs text-[#65594E]">
                          {order.id} · Ref {order.paymentReference}
                          {order.dateLabel ? ` · ${order.dateLabel}` : ''}
                        </p>
                        <p className="mt-1 text-sm font-semibold text-[#2B241E]">
                          {order.itemCount} {order.itemCount === 1 ? 'item' : 'items'} · Meetup arranged in chat
                        </p>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className="text-xs font-semibold text-[#2B5B3F]">
                          {order.paymentStatus === 'verified_stripe'
                            ? 'Paid (Stripe)'
                            : order.paymentStatus === 'verified_test'
                            ? 'Confirmed (Test Mode)'
                            : 'Pay at meetup'}
                        </span>
                        <span className="font-mono text-sm font-semibold tabular-nums text-[#2B241E]">
                          {formatPrice(order.total)}
                        </span>
                        <button
                          type="button"
                          onClick={() => void toggleOrderItems(order.id)}
                          className="text-xs font-semibold text-[#2F4A3A] hover:underline"
                        >
                          {expanded ? 'Hide' : 'Details'}
                        </button>
                      </div>
                    </div>

                    {expanded && (
                      <div className="mt-4 border-t border-[#ECE4D7] pt-3">
                        {lineItems.length === 0 ? (
                          <p className="text-xs text-[#86786A]">Loading items...</p>
                        ) : (
                          <ul className="space-y-2.5 text-sm">
                            {lineItems.map((line) => (
                              <li
                                key={line.id}
                                className="flex flex-wrap items-center justify-between gap-2 text-[#65594E]"
                              >
                                <span>
                                  {line.title}
                                  {line.variant ? ` (${line.variant})` : ''} × {line.quantity}
                                </span>
                                <div className="flex items-center gap-3">
                                  <span className="font-mono tabular-nums text-[#2B241E]">
                                    {formatPrice(line.price * line.quantity)}
                                  </span>
                                  {line.source === 'resale' && line.sellerId && (
                                    <button
                                      type="button"
                                      onClick={() => void onContactOrderSeller(line)}
                                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#2F4A3A] hover:underline"
                                    >
                                      Chat with {line.sellerName || 'seller'}
                                      <ArrowUpRight className="h-3 w-3" />
                                    </button>
                                  )}
                                </div>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 4. Sales */}
      {tab === 'sales' && (
        <div key="sales" className="animate-tab-panel mt-6">
          {salesList.length === 0 ? (
            <div className="editorial-card px-6 py-14 text-center">
              <p className="font-display text-lg font-semibold text-[#2B241E]">
                No completed sales yet
              </p>
              <p className="mt-1 text-sm text-[#65594E]">
                When another student purchases one of your listings, it appears here.
              </p>
            </div>
          ) : (
            <div className="editorial-card divide-y divide-[#DDD3C4] overflow-hidden">
              {salesList.map((sale) => (
                <div
                  key={sale.id}
                  className="flex flex-wrap items-center justify-between gap-4 p-5"
                >
                  <div className="flex min-w-0 items-center gap-4">
                    <div className="h-14 w-16 shrink-0 overflow-hidden rounded-xl bg-[#ECE4D7]">
                      <ProductMedia
                        imageKey={sale.listingImageKey}
                        alt={sale.listingTitle}
                        className="h-full w-full"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="font-mono text-xs text-[#65594E]">
                        {sale.orderId} · {sale.dateLabel}
                      </p>
                      <p className="mt-0.5 truncate font-display text-base font-semibold text-[#2B241E]">
                        {sale.listingTitle}
                      </p>
                      <p className="mt-0.5 text-xs text-[#65594E]">
                        Buyer: <span className="font-medium text-[#2B241E]">{sale.buyerName}</span> ·{' '}
                        <span className={sale.status === 'completed' ? 'text-[#2B5B3F]' : 'text-[#8B5A1F]'}>
                          {sale.status === 'completed' ? 'Handed over' : 'Pending meetup'}
                        </span>{' '}
                        · {sale.paymentStatus === 'paid' ? 'Paid' : 'Pay at meetup'}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span className="font-mono text-sm font-semibold tabular-nums text-[#2B5B3F]">
                      +{formatPrice(sale.amount)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 5. Wishlist */}
      {tab === 'wishlist' && (
        <div key="wishlist" className="animate-tab-panel mt-6">
          {wishlistedItems.length === 0 ? (
            <div className="editorial-card px-6 py-14 text-center">
              <Heart className="mx-auto h-8 w-8 text-[#86786A]" />
              <p className="mt-3 font-display text-lg font-semibold text-[#2B241E]">
                Nothing saved yet
              </p>
              <p className="mt-1 text-sm text-[#65594E]">
                Save items you want to revisit while browsing Shop.
              </p>
              <button
                type="button"
                onClick={onGoShop}
                className="btn-kinetic mt-5 rounded-xl bg-[#2F4A3A] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#23382C]"
              >
                Browse Shop
              </button>
            </div>
          ) : (
            <div className="editorial-card divide-y divide-[#DDD3C4] overflow-hidden">
              {wishlistedItems.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-4 p-5"
                >
                  <button
                    type="button"
                    onClick={() => onOpenProduct(item)}
                    className="flex min-w-0 items-center gap-4 text-left hover:opacity-80"
                  >
                    <div className="h-14 w-16 shrink-0 overflow-hidden rounded-xl border border-[#DDD3C4] bg-[#ECE4D7]">
                      <ProductMedia
                        imageKey={item.imageKey}
                        imageUrl={item.imageUrls?.[0]}
                        alt={item.title}
                        className="h-full w-full"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs text-[#65594E]">
                        {CATEGORY_LABELS[item.category]} · {item.condition} ·{' '}
                        <span className={item.status === 'sold' ? 'font-semibold text-[#8E352E]' : 'font-semibold text-[#2B5B3F]'}>
                          {item.status === 'sold' ? 'Sold' : 'Available'}
                        </span>
                      </p>
                      <p className="mt-0.5 truncate font-display text-base font-semibold text-[#2B241E]">
                        {item.title}
                      </p>
                      <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[#2B241E]">
                        {formatPrice(item.price)}
                      </p>
                    </div>
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenProduct(item)}
                      className="btn-kinetic rounded-xl bg-[#2F4A3A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#23382C]"
                    >
                      View
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleSave(item.id)}
                      className="btn-ghost-kinetic rounded-xl border border-[#DDD3C4] px-3.5 py-2 text-xs font-medium text-[#8E352E] hover:border-[#8E352E]"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 6. Private Profile Details */}
      {tab === 'profile' && (
        <form key="profile" onSubmit={handleSaveProfile} className="animate-tab-panel editorial-card mt-6 max-w-2xl space-y-4 p-6 sm:p-8">
          <p className="text-xs leading-relaxed text-[#65594E]">
            Your phone number and email are kept strictly private and never appear in chats or listings. Fields marked with <span className="text-[#8E352E]">*</span> are required.
          </p>
          <div>
            <label htmlFor="prof-name" className="text-xs font-semibold text-[#2B241E]">
              Display name <span className="text-[#8E352E]">*</span>
            </label>
            <input
              id="prof-name"
              required
              maxLength={BLUEPRINT_LIMITS.maxDisplayName}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[#DDD3C4] bg-[#F4EFE6]/70 px-4 py-2.5 text-sm text-[#2B241E]"
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="prof-major" className="text-xs font-semibold text-[#2B241E]">
                Department / Branch <span className="text-[#8E352E]">*</span>
              </label>
              <input
                id="prof-major"
                required
                maxLength={80}
                value={major}
                onChange={(e) => setMajor(e.target.value)}
                placeholder="Computer Science"
                className="mt-1.5 w-full rounded-xl border border-[#DDD3C4] bg-[#F4EFE6]/70 px-4 py-2.5 text-sm text-[#2B241E]"
              />
            </div>
            <div>
              <label htmlFor="prof-year" className="text-xs font-semibold text-[#2B241E]">
                Year <span className="text-[#8E352E]">*</span>
              </label>
              <input
                id="prof-year"
                required
                maxLength={32}
                value={campusYear}
                onChange={(e) => setCampusYear(e.target.value)}
                placeholder="3rd Year"
                className="mt-1.5 w-full rounded-xl border border-[#DDD3C4] bg-[#F4EFE6]/70 px-4 py-2.5 text-sm text-[#2B241E]"
              />
            </div>
          </div>
          <div>
            <label htmlFor="prof-college" className="text-xs font-semibold text-[#2B241E]">
              College name <span className="text-[#8E352E]">*</span>
            </label>
            <input
              id="prof-college"
              required
              maxLength={BLUEPRINT_LIMITS.maxCollegeName}
              value={collegeName}
              onChange={(e) => setCollegeName(e.target.value)}
              placeholder="Your college or university"
              className="mt-1.5 w-full rounded-xl border border-[#DDD3C4] bg-[#F4EFE6]/70 px-4 py-2.5 text-sm text-[#2B241E]"
            />
          </div>
          <div>
            <label htmlFor="prof-phone" className="text-xs font-semibold text-[#2B241E]">
              Phone <span className="font-normal text-[#86786A]">(optional · private, never shown in chat)</span>
            </label>
            <input
              id="prof-phone"
              maxLength={BLUEPRINT_LIMITS.maxPhone}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
              className="mt-1.5 w-full rounded-xl border border-[#DDD3C4] bg-[#F4EFE6]/70 px-4 py-2.5 text-sm text-[#2B241E]"
            />
          </div>
          <div className="flex flex-wrap items-center gap-4 pt-2">
            <button
              type="submit"
              disabled={savingProfile}
              className="btn-kinetic min-h-[44px] rounded-xl bg-[#2F4A3A] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#23382C] disabled:opacity-50"
            >
              {savingProfile ? 'Saving...' : 'Save details'}
            </button>
            {profileNotice && <p className="text-xs font-medium text-[#2F4A3A]">{profileNotice}</p>}
          </div>
        </form>
      )}
    </section>
  );
}
