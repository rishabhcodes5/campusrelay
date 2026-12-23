import { useEffect, useState } from 'react';
import { LogOut, Trash2 } from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  collection,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  doc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, parseFirestoreUserMessage } from '../lib/firebase';
import {
  BLUEPRINT_LIMITS,
  CATEGORY_LABELS,
  formatPrice,
} from '../types/marketplace';
import type {
  ListingStatus,
  OrderLineItem,
  OrderRecord,
  StudentListing,
  UserProfile,
} from '../types/marketplace';

interface AccountViewProps {
  user: User | null;
  profile: UserProfile | null;
  myListings: StudentListing[];
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onProfileSaved: (next: UserProfile) => void;
  onUpdateListingStatus: (listingId: string, status: ListingStatus) => Promise<void>;
  onDeleteListing: (listingId: string) => Promise<void>;
  onGoSell: () => void;
}

export function AccountView({
  user,
  profile,
  myListings,
  onSignIn,
  onSignOut,
  onProfileSaved,
  onUpdateListingStatus,
  onDeleteListing,
  onGoSell,
}: AccountViewProps) {
  const [tab, setTab] = useState<'orders' | 'listings' | 'profile'>('orders');
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [orderItemsMap, setOrderItemsMap] = useState<Record<string, OrderLineItem[]>>({});

  const [displayName, setDisplayName] = useState('');
  const [major, setMajor] = useState('');
  const [campusYear, setCampusYear] = useState('');
  const [phone, setPhone] = useState('');
  const [dormAddress, setDormAddress] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState('');

  useEffect(() => {
    setDisplayName(profile?.displayName || user?.displayName || '');
    setMajor(profile?.major || '');
    setCampusYear(profile?.campusYear || '');
    setPhone(profile?.phone || '');
    setDormAddress(profile?.dormAddress || '');
  }, [profile, user]);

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
        handleFirestoreError(err, OperationType.LIST, 'orders');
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
    setSavingProfile(true);
    setProfileNotice('');

    const payload: UserProfile = {
      uid: user.uid,
      displayName: displayName.trim().slice(0, BLUEPRINT_LIMITS.maxDisplayName) || 'Campus Student',
      campusEmail: (user.email || 'student@campus.edu').slice(0, 160),
      major: major.trim().slice(0, 80),
      campusYear: campusYear.trim().slice(0, 32),
      phone: phone.trim().slice(0, BLUEPRINT_LIMITS.maxPhone),
      dormAddress: dormAddress.trim().slice(0, BLUEPRINT_LIMITS.maxAddress),
    };

    try {
      await setDoc(doc(db, 'users', user.uid), {
        ...payload,
        createdAt: profile?.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      onProfileSaved(payload);
      setProfileNotice('Profile saved.');
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
      } catch (wrapped) {
        setProfileNotice(parseFirestoreUserMessage(wrapped));
      }
    } finally {
      setSavingProfile(false);
    }
  };

  if (!user) {
    return (
      <section className="mx-auto max-w-4xl px-6 py-16 lg:px-8">
        <h1 className="font-display text-3xl font-bold tracking-tight text-[#14181F]">
          Student Account
        </h1>
        <p className="mt-2 max-w-lg text-[15px] text-[#59616B]">
          Sign in to track your campus orders, manage your student resale listings, save pickup details, and keep your cart synced across devices.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="mt-6 rounded-lg bg-[#1B3B5F] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#132C47]"
        >
          Sign in with Google
        </button>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-5xl px-6 py-12 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E2E2DC] pb-6">
        <div>
          <p className="text-xs font-medium text-[#59616B]">Campus Account</p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-[#14181F]">
            {profile?.displayName || user.displayName || 'Student'}
          </h1>
          <p className="mt-1 text-sm text-[#59616B]">{user.email}</p>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center gap-2 rounded-md border border-[#E2E2DC] bg-[#FFFFFF] px-4 py-2 text-xs font-medium text-[#14181F] hover:border-[#1B3B5F]"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign out
        </button>
      </div>

      {/* Segmented Tabs */}
      <div className="mt-6 inline-flex items-center gap-1 rounded-lg bg-[#ECECE8] p-1">
        {(
          [
            { id: 'orders', label: `Orders (${orders.length})` },
            { id: 'listings', label: `My Listings (${myListings.length})` },
            { id: 'profile', label: 'Profile' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`whitespace-nowrap rounded-md px-4 py-1.5 text-xs font-medium transition-colors ${
              tab === item.id
                ? 'bg-[#FFFFFF] text-[#14181F] shadow-sm'
                : 'text-[#59616B] hover:text-[#14181F]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'orders' && (
        <div className="mt-8">
          {ordersLoading ? (
            <p className="text-sm text-[#59616B]">Loading order history...</p>
          ) : orders.length === 0 ? (
            <div className="border border-[#E2E2DC] bg-[#FFFFFF] px-6 py-12 text-center">
              <p className="font-display text-lg font-semibold text-[#14181F]">
                No orders yet
              </p>
              <p className="mt-1 text-sm text-[#59616B]">
                Completed checkouts and pickup receipts will appear here.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#E2E2DC] border border-[#E2E2DC] bg-[#FFFFFF]">
              {orders.map((order) => {
                const expanded = expandedOrderId === order.id;
                const lineItems = orderItemsMap[order.id] || [];

                return (
                  <div key={order.id} className="p-5">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <p className="font-mono text-xs text-[#59616B]">
                          {order.id} · Ref {order.paymentReference}
                        </p>
                        <p className="mt-1 text-sm font-semibold text-[#14181F]">
                          {order.itemCount} {order.itemCount === 1 ? 'item' : 'items'} ·{' '}
                          {order.fulfillmentMethod === 'pickup' ? 'Pickup at ' : 'Delivery to '}
                          {order.campusAddress}
                        </p>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className="text-xs font-medium text-[#166534]">
                          {order.paymentStatus === 'verified_stripe'
                            ? 'Paid (Stripe)'
                            : order.paymentStatus === 'verified_test'
                            ? 'Verified (Test Mode)'
                            : 'Pay on Pickup'}
                        </span>
                        <span className="font-mono text-sm font-semibold tabular-nums text-[#14181F]">
                          {formatPrice(order.total)}
                        </span>
                        <button
                          type="button"
                          onClick={() => void toggleOrderItems(order.id)}
                          className="text-xs font-medium text-[#1B3B5F] hover:underline"
                        >
                          {expanded ? 'Hide details' : 'Details'}
                        </button>
                      </div>
                    </div>

                    {expanded && (
                      <div className="mt-4 border-t border-[#ECECE8] pt-3">
                        {lineItems.length === 0 ? (
                          <p className="text-xs text-[#78808A]">Loading line items...</p>
                        ) : (
                          <ul className="space-y-1.5 text-sm">
                            {lineItems.map((line) => (
                              <li key={line.id} className="flex justify-between text-[#59616B]">
                                <span>
                                  {line.quantity}× {line.title}
                                  {line.variant ? ` (${line.variant})` : ''}
                                </span>
                                <span className="font-mono tabular-nums text-[#14181F]">
                                  {formatPrice(line.price * line.quantity)}
                                </span>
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

      {tab === 'listings' && (
        <div className="mt-8">
          {myListings.length === 0 ? (
            <div className="border border-[#E2E2DC] bg-[#FFFFFF] px-6 py-12 text-center">
              <p className="font-display text-lg font-semibold text-[#14181F]">
                You haven&apos;t listed any items yet
              </p>
              <p className="mt-1 text-sm text-[#59616B]">
                Post your old books, stationery, or bicycle for fellow students to buy.
              </p>
              <button
                type="button"
                onClick={onGoSell}
                className="mt-5 rounded-lg bg-[#1B3B5F] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#132C47]"
              >
                Create Listing
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#E2E2DC] border border-[#E2E2DC] bg-[#FFFFFF]">
              {myListings.map((lst) => (
                <div
                  key={lst.id}
                  className="flex flex-wrap items-center justify-between gap-4 p-5"
                >
                  <div>
                    <p className="text-xs text-[#59616B]">
                      {CATEGORY_LABELS[lst.category]} · {lst.condition} · {lst.campusLocation}
                    </p>
                    <p className="mt-1 font-display text-base font-semibold text-[#14181F]">
                      {lst.title}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-mono text-sm font-semibold tabular-nums text-[#14181F]">
                      {formatPrice(lst.price)}
                    </span>
                    <span
                      className={`text-xs font-medium ${
                        lst.status === 'sold'
                          ? 'text-[#991B1B]'
                          : lst.status === 'reserved'
                          ? 'text-[#92400E]'
                          : 'text-[#166534]'
                      }`}
                    >
                      {lst.status === 'sold'
                        ? 'Sold'
                        : lst.status === 'reserved'
                        ? 'Reserved'
                        : 'Available'}
                    </span>
                    {lst.status !== 'sold' && (
                      <button
                        type="button"
                        onClick={() => void onUpdateListingStatus(lst.id, 'sold')}
                        className="rounded-md border border-[#E2E2DC] px-3 py-1.5 text-xs font-medium text-[#14181F] hover:border-[#1B3B5F]"
                      >
                        Mark Sold
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label={`Delete ${lst.title}`}
                      onClick={() => void onDeleteListing(lst.id)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#E2E2DC] text-[#991B1B] hover:border-[#991B1B]"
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

      {tab === 'profile' && (
        <form onSubmit={handleSaveProfile} className="mt-8 max-w-xl space-y-4">
          <div>
            <label htmlFor="prof-name" className="text-xs font-medium text-[#14181F]">
              Display name
            </label>
            <input
              id="prof-name"
              required
              maxLength={BLUEPRINT_LIMITS.maxDisplayName}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="mt-1 w-full rounded-md border border-[#E2E2DC] bg-[#FFFFFF] px-3.5 py-2 text-sm text-[#14181F]"
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="prof-major" className="text-xs font-medium text-[#14181F]">
                Major / Department
              </label>
              <input
                id="prof-major"
                maxLength={80}
                value={major}
                onChange={(e) => setMajor(e.target.value)}
                placeholder="Computer Science"
                className="mt-1 w-full rounded-md border border-[#E2E2DC] bg-[#FFFFFF] px-3.5 py-2 text-sm text-[#14181F]"
              />
            </div>
            <div>
              <label htmlFor="prof-year" className="text-xs font-medium text-[#14181F]">
                Class year
              </label>
              <input
                id="prof-year"
                maxLength={32}
                value={campusYear}
                onChange={(e) => setCampusYear(e.target.value)}
                placeholder="Junior (2028)"
                className="mt-1 w-full rounded-md border border-[#E2E2DC] bg-[#FFFFFF] px-3.5 py-2 text-sm text-[#14181F]"
              />
            </div>
          </div>
          <div>
            <label htmlFor="prof-phone" className="text-xs font-medium text-[#14181F]">
              Phone (private, used only for checkout pickup)
            </label>
            <input
              id="prof-phone"
              maxLength={BLUEPRINT_LIMITS.maxPhone}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+1 555 010 2400"
              className="mt-1 w-full rounded-md border border-[#E2E2DC] bg-[#FFFFFF] px-3.5 py-2 text-sm text-[#14181F]"
            />
          </div>
          <div>
            <label htmlFor="prof-dorm" className="text-xs font-medium text-[#14181F]">
              Dorm / Delivery address (private)
            </label>
            <input
              id="prof-dorm"
              maxLength={BLUEPRINT_LIMITS.maxAddress}
              value={dormAddress}
              onChange={(e) => setDormAddress(e.target.value)}
              placeholder="North Residence Hall, Rm 302"
              className="mt-1 w-full rounded-md border border-[#E2E2DC] bg-[#FFFFFF] px-3.5 py-2 text-sm text-[#14181F]"
            />
          </div>

          <div className="flex items-center gap-4 pt-2">
            <button
              type="submit"
              disabled={savingProfile}
              className="rounded-lg bg-[#1B3B5F] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#132C47] disabled:opacity-50"
            >
              {savingProfile ? 'Saving...' : 'Save Profile'}
            </button>
            {profileNotice && <p className="text-xs text-[#59616B]">{profileNotice}</p>}
          </div>
        </form>
      )}
    </section>
  );
}
