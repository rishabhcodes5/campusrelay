import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Bell,
  Heart,
  LogOut,
  MessageSquare,
  Package,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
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
import type { DemoOrderWithItems, DemoSaleRecord } from '../data/demoMarketplace';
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
  isDemo?: boolean;
  profile: UserProfile | null;
  myListings: StudentListing[];
  wishlistedItems: CatalogItem[];
  notifications: NotificationRecord[];
  demoPurchases?: DemoOrderWithItems[];
  demoSales?: DemoSaleRecord[];
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onEnterDemo?: (name: string, email: string) => void;
  onExitDemo?: () => void;
  onProfileSaved: (next: UserProfile) => void;
  onUpdateListingStatus: (listingId: string, status: ListingStatus) => Promise<void>;
  onDeleteListing: (listingId: string) => Promise<void>;
  onToggleSave: (itemId: string) => void;
  onOpenProduct: (item: CatalogItem) => void;
  onMarkNotificationRead: (notifId: string) => Promise<void>;
  onDeleteNotification: (notifId: string) => Promise<void>;
  onOpenNotificationChat: (notif: NotificationRecord) => Promise<void>;
  onContactOrderSeller: (line: OrderLineItem) => Promise<void>;
  onOpenSaleChat?: (sale: DemoSaleRecord) => void;
  onGoSell: () => void;
  onGoShop: () => void;
}

export function AccountView({
  user,
  isDemo = false,
  profile,
  myListings,
  wishlistedItems,
  notifications,
  demoPurchases = [],
  demoSales = [],
  onSignIn,
  onSignOut,
  onEnterDemo,
  onExitDemo,
  onProfileSaved,
  onUpdateListingStatus,
  onDeleteListing,
  onToggleSave,
  onOpenProduct,
  onMarkNotificationRead,
  onDeleteNotification,
  onOpenNotificationChat,
  onContactOrderSeller,
  onOpenSaleChat,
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
  const [phone, setPhone] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState('');

  useEffect(() => {
    setDisplayName(profile?.displayName || user?.displayName || '');
    setMajor(profile?.major || '');
    setCampusYear(profile?.campusYear || '');
    setPhone(profile?.phone || '');
  }, [profile, user, isDemo]);

  useEffect(() => {
    if (isDemo) {
      setOrders(demoPurchases.map((p) => p.order));
      const nextMap: Record<string, OrderLineItem[]> = {};
      demoPurchases.forEach((p) => {
        nextMap[p.order.id] = p.items;
      });
      setOrderItemsMap(nextMap);
      setOrdersLoading(false);
      return;
    }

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
        handleFirestoreError(err, OperationType.LIST, 'orders');
      })
      .finally(() => {
        setOrdersLoading(false);
      });
  }, [user, isDemo, demoPurchases]);

  const toggleOrderItems = async (orderId: string) => {
    if (expandedOrderId === orderId) {
      setExpandedOrderId(null);
      return;
    }
    setExpandedOrderId(orderId);
    if (isDemo || orderItemsMap[orderId]) return;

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
    if (!user && !isDemo) return;
    setSavingProfile(true);
    setProfileNotice('');

    const uid = user ? user.uid : profile?.uid || 'demo-student-aarav';
    const campusEmail = user
      ? (user.email || 'student@college.edu').slice(0, 160)
      : (profile?.campusEmail || 'aarav.sharma@campus.edu').slice(0, 160);

    const payload: UserProfile = {
      uid,
      displayName: displayName.trim().slice(0, BLUEPRINT_LIMITS.maxDisplayName) || 'Student',
      campusEmail,
      major: major.trim().slice(0, 80),
      campusYear: campusYear.trim().slice(0, 32),
      phone: phone.trim().slice(0, BLUEPRINT_LIMITS.maxPhone),
      dormAddress: '',
    };

    if (isDemo) {
      onProfileSaved(payload);
      setProfileNotice('Saved locally in demo mode.');
      setSavingProfile(false);
      return;
    }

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

  if (!user && !isDemo) {
    return (
      <LoginView
        onGoogleSignIn={onSignIn}
        onEnterDemo={onEnterDemo || (() => {})}
      />
    );
  }

  const totalSpent = orders.reduce((sum, o) => sum + (o.total || 0), 0);
  const salesList = isDemo ? demoSales : [];
  const totalEarned = salesList.reduce((sum, s) => sum + (s.amount || 0), 0);
  const activeCount = myListings.filter((l) => l.status !== 'sold').length;
  const soldCount = myListings.filter((l) => l.status === 'sold').length;
  const displayEmail = user?.email || profile?.campusEmail || 'aarav.sharma@campus.edu';

  return (
    <section className="animate-view-switch mx-auto max-w-5xl px-4 py-7 sm:px-6 sm:py-12 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DDD3C4] pb-5 sm:pb-6">
        <div>
          <p className="text-xs font-medium text-[#8C6A43]">
            {isDemo ? 'Demo student account · local preview' : 'Student account'}
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-[#2B241E]">
            {profile?.displayName || user?.displayName || 'Student'}
          </h1>
          <p className="mt-1 text-sm text-[#65594E]">
            {displayEmail}
            {profile?.major ? ` · ${profile.major}` : ''}
            {profile?.campusYear ? `, ${profile.campusYear}` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (isDemo && onExitDemo) {
              onExitDemo();
            } else {
              void onSignOut();
            }
          }}
          className="btn-ghost-kinetic inline-flex items-center gap-2 rounded-md border border-[#DDD3C4] bg-[#FCF9F4] px-4 py-2 text-xs font-medium text-[#2B241E] hover:border-[#2F4A3A]"
        >
          <LogOut className="h-3.5 w-3.5" />
          {isDemo ? 'Exit demo' : 'Sign out'}
        </button>
      </div>

      {/* Account overview summary row */}
      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => setTab('orders')}
          className="vellum-panel rounded-xl p-4 text-left transition-transform duration-150 hover:-translate-y-0.5"
        >
          <div className="flex items-center justify-between text-[#86786A]">
            <span className="text-xs font-medium">Purchases</span>
            <ShoppingBag className="h-4 w-4 text-[#2F4A3A]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#2B241E]">
            {orders.length}
          </p>
          <p className="mt-0.5 font-mono text-xs tabular-nums text-[#65594E]">
            {formatPrice(totalSpent)} spent
          </p>
        </button>

        <button
          type="button"
          onClick={() => setTab('sales')}
          className="vellum-panel rounded-xl p-4 text-left transition-transform duration-150 hover:-translate-y-0.5"
        >
          <div className="flex items-center justify-between text-[#86786A]">
            <span className="text-xs font-medium">Sales</span>
            <ArrowUpRight className="h-4 w-4 text-[#2B5B3F]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#2B241E]">
            {salesList.length}
          </p>
          <p className="mt-0.5 font-mono text-xs tabular-nums text-[#65594E]">
            {formatPrice(totalEarned)} earned
          </p>
        </button>

        <button
          type="button"
          onClick={() => setTab('listings')}
          className="vellum-panel rounded-xl p-4 text-left transition-transform duration-150 hover:-translate-y-0.5"
        >
          <div className="flex items-center justify-between text-[#86786A]">
            <span className="text-xs font-medium">My listings</span>
            <Package className="h-4 w-4 text-[#8C6A43]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#2B241E]">
            {myListings.length}
          </p>
          <p className="mt-0.5 text-xs text-[#65594E]">
            {activeCount} available · {soldCount} sold
          </p>
        </button>

        <button
          type="button"
          onClick={() => setTab('wishlist')}
          className="vellum-panel rounded-xl p-4 text-left transition-transform duration-150 hover:-translate-y-0.5"
        >
          <div className="flex items-center justify-between text-[#86786A]">
            <span className="text-xs font-medium">Wishlist</span>
            <Heart className="h-4 w-4 text-[#8E352E]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#2B241E]">
            {wishlistedItems.length}
          </p>
          <p className="mt-0.5 text-xs text-[#65594E]">
            Saved for later
          </p>
        </button>
      </div>

      <div className="no-scrollbar mt-6 flex items-center gap-1.5 overflow-x-auto rounded-xl border border-[#DDD3C4]/80 bg-[#ECE4D7] p-1.5">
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
            className={`btn-tab-pill shrink-0 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-medium sm:px-4 ${
              tab === item.id
                ? 'is-active bg-[#FCF9F4] text-[#2B241E]'
                : 'text-[#65594E] hover:text-[#2B241E]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* 1. Seller Order Notifications */}
      {tab === 'notifications' && (
        <div key="notifications" className="animate-tab-panel mt-7">
          {notifications.length === 0 ? (
            <div className="rounded-xl border border-[#DDD3C4] bg-[#FCF9F4] px-6 py-12 text-center shadow-[0_12px_28px_-16px_rgba(43,36,30,0.12)]">
              <Bell className="mx-auto h-8 w-8 text-[#86786A]" />
              <p className="mt-3 font-display text-lg font-semibold text-[#2B241E]">
                No order alerts yet
              </p>
              <p className="mt-1 text-sm text-[#65594E]">
                New orders appear here so you can coordinate the handover directly in chat.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#DDD3C4] overflow-hidden rounded-xl border border-[#DDD3C4] bg-[#FCF9F4] shadow-[0_12px_28px_-16px_rgba(43,36,30,0.12)]">
              {notifications.map((notif) => (
                <div
                  key={notif.id}
                  className={`flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5 ${
                    notif.read ? 'bg-[#FCF9F4]' : 'bg-[#E9EFEA]/55'
                  }`}
                >
                  <div className="flex min-w-0 items-start gap-3 sm:gap-4">
                    <div className="h-14 w-16 shrink-0 overflow-hidden rounded-md bg-[#ECE4D7]">
                      <ProductMedia
                        imageKey={notif.listingImageKey}
                        alt={notif.listingTitle}
                        className="h-full w-full"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {!notif.read && (
                          <span className="rounded bg-[#2F4A3A] px-1.5 py-0.5 text-[10px] font-semibold text-white uppercase">
                            New order
                          </span>
                        )}
                        <p className="truncate text-sm font-semibold text-[#2B241E]">
                          {notif.listingTitle} ·{' '}
                          <span className="font-mono tabular-nums">
                            {formatPrice(notif.amount)}
                          </span>
                        </p>
                      </div>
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
                      className="btn-kinetic inline-flex items-center gap-1.5 rounded-md bg-[#2F4A3A] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#23382C]"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      Chat with buyer
                    </button>
                    {!notif.read && (
                      <button
                        type="button"
                        onClick={() => void onMarkNotificationRead(notif.id)}
                        className="btn-ghost-kinetic rounded-md border border-[#DDD3C4] bg-[#FCF9F4] px-3 py-2 text-xs font-medium text-[#2B241E] hover:border-[#2F4A3A]"
                      >
                        Mark read
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label="Dismiss notification"
                      onClick={() => void onDeleteNotification(notif.id)}
                      className="btn-ghost-kinetic inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#DDD3C4] text-[#86786A] hover:border-[#8E352E] hover:text-[#8E352E]"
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

      {/* 2. My Listings with Available <-> Sold Toggle */}
      {tab === 'listings' && (
        <div key="listings" className="animate-tab-panel mt-7">
          {myListings.length === 0 ? (
            <div className="rounded-xl border border-[#DDD3C4] bg-[#FCF9F4] px-6 py-12 text-center shadow-[0_12px_28px_-16px_rgba(43,36,30,0.12)]">
              <p className="font-display text-lg font-semibold text-[#2B241E]">
                No active listings
              </p>
              <p className="mt-1 text-sm text-[#65594E]">
                Publish pre-owned books, electronics, apparel, or gear for students on campus.
              </p>
              <button
                type="button"
                onClick={onGoSell}
                className="btn-kinetic mt-5 rounded-lg bg-[#2F4A3A] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#23382C]"
              >
                List an item
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#DDD3C4] overflow-hidden rounded-xl border border-[#DDD3C4] bg-[#FCF9F4] shadow-[0_12px_28px_-16px_rgba(43,36,30,0.12)]">
              {myListings.map((lst) => {
                const isSold = lst.status === 'sold';
                return (
                  <div
                    key={lst.id}
                    className="flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5"
                  >
                    <div className="flex min-w-0 items-center gap-3 sm:gap-4">
                      <div className="h-14 w-16 shrink-0 overflow-hidden rounded-md bg-[#ECE4D7]">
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
                      {/* Segmented Available / Sold toggle */}
                      <div
                        role="group"
                        aria-label={`Availability status for ${lst.title}`}
                        className="inline-flex items-center rounded-lg border border-[#DDD3C4] bg-[#F4EFE6] p-1"
                      >
                        <button
                          type="button"
                          onClick={() => void onUpdateListingStatus(lst.id, 'available')}
                          className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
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
                          className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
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
                        className="btn-ghost-kinetic inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#DDD3C4] text-[#8E352E] hover:border-[#8E352E]"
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
        <div key="orders" className="animate-tab-panel mt-7">
          {ordersLoading ? (
            <p className="text-sm text-[#65594E]">Loading orders...</p>
          ) : orders.length === 0 ? (
            <div className="rounded-xl border border-[#DDD3C4] bg-[#FCF9F4] px-6 py-12 text-center shadow-[0_12px_28px_-16px_rgba(43,36,30,0.12)]">
              <p className="font-display text-lg font-semibold text-[#2B241E]">
                No purchases yet
              </p>
              <p className="mt-1 text-sm text-[#65594E]">
                Completed orders appear here with quick access to seller chat.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#DDD3C4] overflow-hidden rounded-xl border border-[#DDD3C4] bg-[#FCF9F4] shadow-[0_12px_28px_-16px_rgba(43,36,30,0.12)]">
              {orders.map((order) => {
                const expanded = expandedOrderId === order.id;
                const lineItems = orderItemsMap[order.id] || [];

                return (
                  <div key={order.id} className="p-4 sm:p-5">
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
                        <span className="text-xs font-medium text-[#2B5B3F]">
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
                          className="text-xs font-medium text-[#2F4A3A] hover:underline"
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
                                className="flex flex-wrap items-center justify-between gap-3 text-[#65594E]"
                              >
                                <span>
                                  {line.quantity}× {line.title}
                                  {line.sellerName ? ` (Seller: ${line.sellerName})` : ''}
                                </span>
                                <div className="flex items-center gap-3">
                                  <span className="font-mono tabular-nums text-[#2B241E]">
                                    {formatPrice(line.price * line.quantity)}
                                  </span>
                                  {line.source === 'resale' && line.sellerId && (
                                    <button
                                      type="button"
                                      onClick={() => void onContactOrderSeller(line)}
                                      className="inline-flex items-center gap-1 rounded border border-[#2F4A3A]/40 px-2.5 py-1 text-xs font-medium text-[#2F4A3A] hover:bg-[#E9EFEA]"
                                    >
                                      <MessageSquare className="h-3 w-3" />
                                      Chat with seller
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

      {/* 3b. Sales History */}
      {tab === 'sales' && (
        <div key="sales" className="animate-tab-panel mt-7">
          {salesList.length === 0 ? (
            <div className="rounded-xl border border-[#DDD3C4] bg-[#FCF9F4] px-6 py-12 text-center shadow-[0_12px_28px_-16px_rgba(43,36,30,0.12)]">
              <ArrowUpRight className="mx-auto h-8 w-8 text-[#86786A]" />
              <p className="mt-3 font-display text-lg font-semibold text-[#2B241E]">
                No completed sales yet
              </p>
              <p className="mt-1 text-sm text-[#65594E]">
                Sold listings and earnings appear here once a buyer places an order.
              </p>
              <button
                type="button"
                onClick={onGoSell}
                className="btn-kinetic mt-5 rounded-lg bg-[#2F4A3A] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#23382C]"
              >
                List an item
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#DDD3C4] overflow-hidden rounded-xl border border-[#DDD3C4] bg-[#FCF9F4] shadow-[0_12px_28px_-16px_rgba(43,36,30,0.12)]">
              {salesList.map((sale) => (
                <div
                  key={sale.id}
                  className="flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5"
                >
                  <div className="flex min-w-0 items-center gap-3 sm:gap-4">
                    <div className="h-14 w-16 shrink-0 overflow-hidden rounded-md bg-[#ECE4D7]">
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
                    <button
                      type="button"
                      onClick={() => onOpenSaleChat?.(sale)}
                      className="btn-ghost-kinetic inline-flex items-center gap-1.5 rounded-md border border-[#2F4A3A]/40 bg-[#FCF9F4] px-3 py-1.5 text-xs font-medium text-[#2F4A3A] hover:bg-[#E9EFEA]"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      Open chat
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4. Wishlist */}
      {tab === 'wishlist' && (
        <div key="wishlist" className="animate-tab-panel mt-7">
          {wishlistedItems.length === 0 ? (
            <div className="rounded-xl border border-[#DDD3C4] bg-[#FCF9F4] px-6 py-12 text-center shadow-[0_12px_28px_-16px_rgba(43,36,30,0.12)]">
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
                className="btn-kinetic mt-5 rounded-lg bg-[#2F4A3A] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#23382C]"
              >
                Browse Shop
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#DDD3C4] overflow-hidden rounded-xl border border-[#DDD3C4] bg-[#FCF9F4] shadow-[0_12px_28px_-16px_rgba(43,36,30,0.12)]">
              {wishlistedItems.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5"
                >
                  <button
                    type="button"
                    onClick={() => onOpenProduct(item)}
                    className="flex min-w-0 items-center gap-3 text-left hover:opacity-80 sm:gap-4"
                  >
                    <div className="h-14 w-16 shrink-0 overflow-hidden rounded-md bg-[#ECE4D7]">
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
                        <span className={item.status === 'sold' ? 'text-[#8E352E]' : 'text-[#2B5B3F]'}>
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
                      className="btn-kinetic rounded-md bg-[#2F4A3A] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#23382C]"
                    >
                      View
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleSave(item.id)}
                      className="btn-ghost-kinetic rounded-md border border-[#DDD3C4] px-3 py-1.5 text-xs font-medium text-[#8E352E] hover:border-[#8E352E]"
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

      {/* 5. Private Profile Details */}
      {tab === 'profile' && (
        <form key="profile" onSubmit={handleSaveProfile} className="animate-tab-panel mt-7 max-w-xl space-y-4">
          <p className="text-xs leading-relaxed text-[#65594E]">
            Your phone number and email are kept strictly private and never appear in chats or listings.
          </p>
          <div>
            <label htmlFor="prof-name" className="text-xs font-medium text-[#2B241E]">
              Display name
            </label>
            <input
              id="prof-name"
              required
              maxLength={BLUEPRINT_LIMITS.maxDisplayName}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="mt-1 w-full rounded-md border border-[#DDD3C4] bg-[#FCF9F4] px-3.5 py-2.5 text-sm text-[#2B241E]"
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="prof-major" className="text-xs font-medium text-[#2B241E]">
                Course / Branch
              </label>
              <input
                id="prof-major"
                maxLength={80}
                value={major}
                onChange={(e) => setMajor(e.target.value)}
                placeholder="B.Tech CSE"
                className="mt-1 w-full rounded-md border border-[#DDD3C4] bg-[#FCF9F4] px-3.5 py-2.5 text-sm text-[#2B241E]"
              />
            </div>
            <div>
              <label htmlFor="prof-year" className="text-xs font-medium text-[#2B241E]">
                Year
              </label>
              <input
                id="prof-year"
                maxLength={32}
                value={campusYear}
                onChange={(e) => setCampusYear(e.target.value)}
                placeholder="3rd Year"
                className="mt-1 w-full rounded-md border border-[#DDD3C4] bg-[#FCF9F4] px-3.5 py-2.5 text-sm text-[#2B241E]"
              />
            </div>
          </div>
          <div>
            <label htmlFor="prof-phone" className="text-xs font-medium text-[#2B241E]">
              Phone (private — never shown in chat)
            </label>
            <input
              id="prof-phone"
              maxLength={BLUEPRINT_LIMITS.maxPhone}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
              className="mt-1 w-full rounded-md border border-[#DDD3C4] bg-[#FCF9F4] px-3.5 py-2.5 text-sm text-[#2B241E]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-2">
            <button
              type="submit"
              disabled={savingProfile}
              className="btn-kinetic min-h-[42px] rounded-lg bg-[#2F4A3A] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#23382C] disabled:opacity-50"
            >
              {savingProfile ? 'Saving...' : 'Save details'}
            </button>
            {profileNotice && <p className="text-xs text-[#65594E]">{profileNotice}</p>}
          </div>
        </form>
      )}
    </section>
  );
}
