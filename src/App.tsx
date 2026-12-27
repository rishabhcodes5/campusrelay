import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Analytics } from '@vercel/analytics/react';
import {
  ArrowUpRight,
  Bell,
  Bike,
  BookOpen,
  Heart,
  Lamp,
  Laptop,
  MessageSquare,
  PenTool,
  Search,
  ShieldCheck,
  Shirt,
} from 'lucide-react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  parseFirestoreUserMessage,
} from './lib/firebase';
import { readUploadedImagesMap, removeListingImages } from './lib/listingImages';
import { AmbientBackdrop } from './components/AmbientBackdrop';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import {
  FlyingCartOverlay,
  RippleButton,
} from './components/MotionPrimitives';
import type { FlyingItem } from './components/MotionPrimitives';
import { ProductCard } from './components/ProductCard';
import { ProductDetailView } from './components/ProductDetailView';
import { QuickViewModal } from './components/QuickViewModal';
import { CartDrawer } from './components/CartDrawer';
import { SellListingView } from './components/SellListingView';
import { MessagesView } from './components/MessagesView';
import { AccountView } from './components/AccountView';
import {
  DEFAULT_DEMO_PROFILE,
  DEMO_CONVERSATIONS,
  DEMO_MESSAGES,
  DEMO_NOTIFICATIONS,
  DEMO_PURCHASES,
  DEMO_SALES,
  DEMO_USER_ID,
  SAMPLE_STUDENT_LISTINGS,
} from './data/demoMarketplace';
import type { DemoOrderWithItems, DemoSaleRecord } from './data/demoMarketplace';
import {
  BLUEPRINT_LIMITS,
  CATEGORIES,
  buildConversationId,
  sanitizeIdSegment,
} from './types/marketplace';
import type {
  AppView,
  CartEntry,
  CatalogItem,
  CategoryId,
  ChatMessageRecord,
  ConversationRecord,
  ImageKey,
  ListingStatus,
  NotificationRecord,
  OrderLineItem,
  StudentListing,
  UserProfile,
} from './types/marketplace';

const GUEST_CART_KEY = 'quadmarket_guest_cart_v3';
const SAVED_ITEMS_KEY = 'quadmarket_wishlist_v2';

function readGuestCart(): CartEntry[] {
  try {
    const raw = localStorage.getItem(GUEST_CART_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeGuestCart(items: CartEntry[]) {
  try {
    localStorage.setItem(GUEST_CART_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota issues
  }
}

function readLocalWishlist(): string[] {
  try {
    const raw = localStorage.getItem(SAVED_ITEMS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

function writeLocalWishlist(ids: string[]) {
  try {
    localStorage.setItem(SAVED_ITEMS_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage quota issues
  }
}

const CATEGORY_META: Record<CategoryId, { icon: typeof Shirt; note: string }> = {
  clothing: { icon: Shirt, note: 'Hoodies, jackets & layers' },
  electronics: { icon: Laptop, note: 'Audio, hubs & study gear' },
  stationery: { icon: PenTool, note: 'Pens, calculators & tools' },
  books: { icon: BookOpen, note: 'Textbooks & exam notes' },
  bicycles: { icon: Bike, note: 'Cycles, locks & rides' },
  dorm: { icon: Lamp, note: 'Lamps, desks & storage' },
};

function listingToCatalogItem(lst: StudentListing): CatalogItem {
  return {
    id: lst.id,
    source: 'resale',
    title: lst.title,
    description: lst.description,
    category: lst.category,
    condition: lst.condition,
    price: lst.price,
    originalPrice: lst.originalPrice,
    imageKey: lst.imageKey,
    imageUrls: lst.imageUrls,
    campusLocation: lst.campusLocation,
    sellerId: lst.sellerId,
    sellerName: lst.sellerName,
    negotiable: lst.negotiable,
    status: lst.status,
    details: lst.details,
  };
}

function QuadMarketApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  // Demo student account state (local preview alongside real Google Auth)
  const [demoMode, setDemoMode] = useState(false);
  const [demoProfile, setDemoProfile] = useState<UserProfile>(DEFAULT_DEMO_PROFILE);
  const [demoListings, setDemoListings] = useState<StudentListing[]>(SAMPLE_STUDENT_LISTINGS);
  const [demoPurchases, setDemoPurchases] = useState<DemoOrderWithItems[]>(DEMO_PURCHASES);
  const [demoSales] = useState<DemoSaleRecord[]>(DEMO_SALES);
  const [demoNotifications, setDemoNotifications] = useState<NotificationRecord[]>(DEMO_NOTIFICATIONS);
  const [demoConversations, setDemoConversations] = useState<ConversationRecord[]>(DEMO_CONVERSATIONS);
  const [demoMessagesMap, setDemoMessagesMap] = useState<Record<string, ChatMessageRecord[]>>(DEMO_MESSAGES);

  const [view, setView] = useState<AppView>('home');
  const [selectedProduct, setSelectedProduct] = useState<CatalogItem | null>(null);
  const [quickViewItem, setQuickViewItem] = useState<CatalogItem | null>(null);

  const [selectedCategory, setSelectedCategory] = useState<CategoryId | 'all'>('all');
  const [onlyWishlist, setOnlyWishlist] = useState(false);
  const [hideSold, setHideSold] = useState(false);
  const [savedIds, setSavedIds] = useState<string[]>(() => readLocalWishlist());
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'price-desc'>('featured');

  const [listings, setListings] = useState<StudentListing[]>([]);
  const [listingsLoading, setListingsLoading] = useState(true);
  const [photoVersion, setPhotoVersion] = useState(0);

  const [cartItems, setCartItems] = useState<CartEntry[]>(() => readGuestCart());
  const [cartOpen, setCartOpen] = useState(false);

  const [flyingItems, setFlyingItems] = useState<FlyingItem[]>([]);
  const [bagBumpKey, setBagBumpKey] = useState(0);
  const bagBtnRef = useRef<HTMLDivElement | null>(null);
  const flySeqRef = useRef(0);

  const [buyerConvs, setBuyerConvs] = useState<ConversationRecord[]>([]);
  const [sellerConvs, setSellerConvs] = useState<ConversationRecord[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);

  const [toast, setToast] = useState<string>('');
  const toastTimerRef = useRef<number | null>(null);
  const catalogSectionRef = useRef<HTMLElement | null>(null);

  const activeUid = user ? user.uid : demoMode ? DEMO_USER_ID : null;
  const activeProfile = user ? profile : demoMode ? demoProfile : null;

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(''), 2800);
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        setProfile(null);
        setCartItems(readGuestCart());
        setSavedIds(readLocalWishlist());
        setBuyerConvs([]);
        setSellerConvs([]);
        setNotifications([]);
        return;
      }

      // Real Google sign-in exits demo mode automatically
      setDemoMode(false);

      try {
        const snap = await getDoc(doc(db, 'users', nextUser.uid));
        if (snap.exists()) {
          setProfile(snap.data() as UserProfile);
        } else {
          setProfile(null);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `users/${nextUser.uid}`);
      }

      try {
        const cartPath = `users/${nextUser.uid}/cartItems`;
        const cartSnap = await getDocs(query(collection(db, cartPath), limit(30)));
        const dbItems = cartSnap.docs.map((d) => d.data() as CartEntry);
        if (dbItems.length > 0) {
          setCartItems(dbItems);
        } else {
          setCartItems(readGuestCart());
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, `users/${nextUser.uid}/cartItems`);
      }

      try {
        const wishPath = `users/${nextUser.uid}/wishlist`;
        const wishSnap = await getDocs(
          query(collection(db, wishPath), where('userId', '==', nextUser.uid), limit(50))
        );
        const ids = wishSnap.docs.map((d) => d.id);
        setSavedIds(ids);
        writeLocalWishlist(ids);
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, `users/${nextUser.uid}/wishlist`);
      }
    });

    return unsubscribe;
  }, []);

  const loadListings = useCallback(async () => {
    setListingsLoading(true);
    try {
      const q = query(
        collection(db, 'listings'),
        where('status', 'in', ['available', 'reserved', 'sold']),
        limit(50)
      );
      const snap = await getDocs(q);
      const rows = snap.docs.map((d) => d.data() as StudentListing);
      rows.sort((a, b) => {
        const at = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        const bt = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        return bt - at;
      });
      setListings(rows);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'listings');
    } finally {
      setListingsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadListings();
  }, [loadListings]);

  // Real-time listeners for conversations & seller order notifications
  useEffect(() => {
    if (!authReady || !user) return;
    const uid = user.uid;

    const qBuyer = query(
      collection(db, 'conversations'),
      where('buyerId', '==', uid),
      limit(30)
    );
    const qSeller = query(
      collection(db, 'conversations'),
      where('sellerId', '==', uid),
      limit(30)
    );
    const qNotifs = query(
      collection(db, 'notifications'),
      where('recipientId', '==', uid),
      limit(30)
    );

    const unsubBuyer = onSnapshot(
      qBuyer,
      (snap) => {
        setBuyerConvs(snap.docs.map((d) => d.data() as ConversationRecord));
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'conversations');
      }
    );

    const unsubSeller = onSnapshot(
      qSeller,
      (snap) => {
        setSellerConvs(snap.docs.map((d) => d.data() as ConversationRecord));
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'conversations');
      }
    );

    const unsubNotifs = onSnapshot(
      qNotifs,
      (snap) => {
        const rows = snap.docs.map((d) => d.data() as NotificationRecord);
        rows.sort((a, b) => {
          const at = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
          const bt = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
          return bt - at;
        });
        setNotifications(rows);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'notifications');
      }
    );

    return () => {
      unsubBuyer();
      unsubSeller();
      unsubNotifs();
    };
  }, [authReady, user?.uid]);

  const conversations = useMemo(() => {
    const map = new Map<string, ConversationRecord>();
    [...buyerConvs, ...sellerConvs].forEach((c) => map.set(c.id, c));
    const localThreads = demoMode
      ? demoConversations
      : demoConversations.filter((c) => user && (c.buyerId === user.uid || c.sellerId === user.uid));
    localThreads.forEach((c) => map.set(c.id, c));
    return Array.from(map.values()).sort((a, b) => {
      const at = (a.updatedAt as { seconds?: number } | undefined)?.seconds ?? 0;
      const bt = (b.updatedAt as { seconds?: number } | undefined)?.seconds ?? 0;
      return bt - at;
    });
  }, [buyerConvs, sellerConvs, demoConversations, demoMode, user]);

  const activeNotifications = useMemo(
    () => (demoMode ? demoNotifications : notifications),
    [demoMode, demoNotifications, notifications]
  );

  const unreadMessages = useMemo(() => {
    if (!activeUid) return 0;
    return conversations.filter((c) => c.unreadFor === activeUid).length;
  }, [conversations, activeUid]);

  const unreadNotifications = useMemo(
    () => activeNotifications.filter((n) => !n.read).length,
    [activeNotifications]
  );

  const handleSignIn = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      setDemoMode(false);
      showToast('Welcome back.');
    } catch {
      showToast('Sign-in was canceled.');
    }
  }, [showToast]);

  const handleEnterDemo = useCallback(
    (name: string, email: string) => {
      const nextProfile: UserProfile = {
        ...DEFAULT_DEMO_PROFILE,
        displayName: name.trim().slice(0, BLUEPRINT_LIMITS.maxDisplayName) || DEFAULT_DEMO_PROFILE.displayName,
        campusEmail: email.trim().slice(0, 160) || DEFAULT_DEMO_PROFILE.campusEmail,
      };
      setDemoProfile(nextProfile);
      setDemoMode(true);
      setSavedIds((prev) => {
        if (prev.length > 0) return prev;
        const seeded = ['sample-elec-headphones', 'sample-bike-commuter'];
        writeLocalWishlist(seeded);
        return seeded;
      });
      setView('account');
      showToast(`Signed into demo account as ${nextProfile.displayName}.`);
    },
    [showToast]
  );

  const handleExitDemo = useCallback(() => {
    setDemoMode(false);
    setView('home');
    showToast('Exited demo account.');
  }, [showToast]);

  const handleSignOut = useCallback(async () => {
    await signOut(auth);
    setDemoMode(false);
    setView('home');
    showToast('Signed out.');
  }, [showToast]);

  const handleToggleSave = useCallback(
    (itemId: string) => {
      const exists = savedIds.includes(itemId);
      const next = exists ? savedIds.filter((id) => id !== itemId) : [...savedIds, itemId];
      setSavedIds(next);
      writeLocalWishlist(next);
      showToast(exists ? 'Removed from wishlist.' : 'Saved to wishlist.');

      if (user) {
        const safeId = sanitizeIdSegment(itemId);
        const wishRef = doc(db, 'users', user.uid, 'wishlist', safeId);
        if (exists) {
          void deleteDoc(wishRef).catch((err) => {
            handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/wishlist/${safeId}`);
          });
        } else {
          void setDoc(wishRef, {
            id: safeId,
            userId: user.uid,
            listingId: safeId,
            createdAt: serverTimestamp(),
          }).catch((err) => {
            handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/wishlist/${safeId}`);
          });
        }
      }
    },
    [savedIds, showToast, user]
  );

  const persistCartItem = useCallback(
    async (entry: CartEntry) => {
      if (!user) return;
      const itemPath = `users/${user.uid}/cartItems/${entry.id}`;
      try {
        await setDoc(doc(db, itemPath), {
          ...entry,
          userId: user.uid,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, itemPath);
      }
    },
    [user]
  );

  const launchFlyAnimation = useCallback((item: CatalogItem, originEl?: HTMLElement | null) => {
    if (!originEl || !bagBtnRef.current) {
      setBagBumpKey((k) => k + 1);
      return;
    }
    const startRect = originEl.getBoundingClientRect();
    const endRect = bagBtnRef.current.getBoundingClientRect();
    const id = flySeqRef.current++;

    setFlyingItems((prev) => [
      ...prev.slice(-3),
      {
        id,
        imageKey: item.imageKey,
        title: item.title,
        startX: startRect.left + startRect.width / 2,
        startY: startRect.top + startRect.height / 2,
        targetX: endRect.left + endRect.width / 2,
        targetY: endRect.top + endRect.height / 2,
      },
    ]);

    window.setTimeout(() => {
      setFlyingItems((prev) => prev.filter((f) => f.id !== id));
      setBagBumpKey((k) => k + 1);
    }, 480);
  }, []);

  const handleAddToCart = useCallback(
    (item: CatalogItem, explicitVariant?: string, originEl?: HTMLElement | null) => {
      if (item.status === 'sold') return;
      if (activeUid && item.sellerId === activeUid) {
        showToast('That’s your own listing.');
        return;
      }
      const variant = (explicitVariant ?? '').slice(0, BLUEPRINT_LIMITS.maxVariant);
      const entryId = `${sanitizeIdSegment(item.id)}_${sanitizeIdSegment(variant || 'std')}`.slice(
        0,
        120
      );

      setCartItems((prev) => {
        const existing = prev.find((p) => p.id === entryId);
        let next: CartEntry[];
        let updated: CartEntry;

        if (existing) {
          updated = { ...existing, quantity: 1 };
          next = prev.map((p) => (p.id === entryId ? updated : p));
        } else {
          updated = {
            id: entryId,
            productId: item.id,
            source: 'resale',
            title: item.title.slice(0, BLUEPRINT_LIMITS.maxTitle),
            category: item.category,
            price: item.price,
            quantity: 1,
            variant,
            imageKey: item.imageKey,
            imageUrl: item.imageUrls?.[0],
            sellerId: item.sellerId,
            sellerName: item.sellerName,
          };
          next = [...prev, updated];
        }

        if (user) {
          void persistCartItem(updated);
        } else {
          writeGuestCart(next);
        }
        return next;
      });

      launchFlyAnimation(item, originEl);
      showToast(`Added ${item.title} to bag.`);
    },
    [launchFlyAnimation, persistCartItem, showToast, user, activeUid]
  );

  const handleUpdateQty = useCallback(
    (itemId: string, delta: number) => {
      setCartItems((prev) => {
        const target = prev.find((p) => p.id === itemId);
        if (!target) return prev;
        const nextQty = target.quantity + delta;
        if (nextQty <= 0) {
          const filtered = prev.filter((p) => p.id !== itemId);
          if (user) {
            void deleteDoc(doc(db, 'users', user.uid, 'cartItems', itemId)).catch((err) => {
              handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/cartItems/${itemId}`);
            });
          } else {
            writeGuestCart(filtered);
          }
          return filtered;
        }
        const capped = Math.min(1, nextQty);
        const updated = { ...target, quantity: capped };
        const next = prev.map((p) => (p.id === itemId ? updated : p));
        if (user) {
          void persistCartItem(updated);
        } else {
          writeGuestCart(next);
        }
        return next;
      });
    },
    [persistCartItem, user]
  );

  const handleRemoveCartItem = useCallback(
    (itemId: string) => {
      setCartItems((prev) => {
        const next = prev.filter((p) => p.id !== itemId);
        if (user) {
          void deleteDoc(doc(db, 'users', user.uid, 'cartItems', itemId)).catch((err) => {
            handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/cartItems/${itemId}`);
          });
        } else {
          writeGuestCart(next);
        }
        return next;
      });
    },
    [user]
  );

  const handleClearCart = useCallback(async () => {
    const current = [...cartItems];
    setCartItems([]);
    writeGuestCart([]);
    if (!user || current.length === 0) return;

    const batch = writeBatch(db);
    current.forEach((item) => {
      batch.delete(doc(db, 'users', user.uid, 'cartItems', item.id));
    });
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/cartItems`);
    }
  }, [cartItems, user]);

  const handleSendDemoMessage = useCallback(
    (
      convId: string,
      kind: 'text' | 'offer' | 'meetup' | 'order',
      text: string,
      offerAmount: number
    ) => {
      if (!activeUid) return;
      const senderName = activeProfile?.displayName || user?.displayName || 'Aarav Sharma';
      const msg: ChatMessageRecord = {
        id: `dmsg_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        senderId: activeUid,
        senderName,
        text,
        kind,
        offerAmount,
      };
      setDemoMessagesMap((prev) => ({
        ...prev,
        [convId]: [...(prev[convId] || []), msg],
      }));
      setDemoConversations((prev) =>
        prev.map((c) =>
          c.id === convId
            ? {
                ...c,
                lastMessageText: text.slice(0, BLUEPRINT_LIMITS.maxLastMessage),
                lastMessageSenderId: activeUid,
                lastOfferAmount: offerAmount > 0 ? offerAmount : c.lastOfferAmount,
                unreadFor: '',
              }
            : c
        )
      );
    },
    [activeUid, activeProfile?.displayName, user?.displayName]
  );

  const handleMarkDemoRead = useCallback((convId: string) => {
    setDemoConversations((prev) =>
      prev.map((c) => (c.id === convId ? { ...c, unreadFor: '' } : c))
    );
  }, []);

  const createLocalConversation = useCallback(
    (
      target: {
        listingId: string;
        title: string;
        price: number;
        imageKey: ImageKey;
        sellerId: string;
        sellerName: string;
      },
      initialOrderMessage?: string
    ): string | null => {
      if (!activeUid) return null;
      const convId = `demo_conv_${sanitizeIdSegment(activeUid)}_${sanitizeIdSegment(target.listingId)}`.slice(0, 120);
      const buyerName = activeProfile?.displayName || user?.displayName || 'Aarav Sharma';

      setDemoConversations((prev) => {
        const exists = prev.find((c) => c.id === convId || (c.listingId === target.listingId && c.buyerId === activeUid));
        if (exists) {
          return prev.map((c) =>
            c.id === exists.id && initialOrderMessage
              ? { ...c, lastMessageText: initialOrderMessage.slice(0, BLUEPRINT_LIMITS.maxLastMessage), lastMessageSenderId: activeUid }
              : c
          );
        }
        const created: ConversationRecord = {
          id: convId,
          listingId: target.listingId,
          listingTitle: target.title.slice(0, BLUEPRINT_LIMITS.maxTitle),
          listingPrice: target.price,
          listingImageKey: target.imageKey,
          buyerId: activeUid,
          buyerName,
          sellerId: target.sellerId,
          sellerName: target.sellerName.slice(0, BLUEPRINT_LIMITS.maxDisplayName),
          lastMessageText: initialOrderMessage
            ? initialOrderMessage.slice(0, BLUEPRINT_LIMITS.maxLastMessage)
            : '',
          lastMessageSenderId: initialOrderMessage ? activeUid : '',
          lastOfferAmount: 0,
          unreadFor: '',
        };
        return [created, ...prev];
      });

      if (initialOrderMessage) {
        const msg: ChatMessageRecord = {
          id: `dmsg_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          senderId: activeUid,
          senderName: buyerName,
          text: initialOrderMessage,
          kind: 'order',
          offerAmount: 0,
        };
        setDemoMessagesMap((prev) => ({
          ...prev,
          [convId]: [...(prev[convId] || []), msg],
        }));
      }

      return convId;
    },
    [activeUid, activeProfile?.displayName, user?.displayName]
  );

  // Shared helper: creates (if missing) a privacy-safe conversation between buyer & seller
  const ensureConversation = useCallback(
    async (
      target: {
        listingId: string;
        title: string;
        price: number;
        imageKey: ImageKey;
        sellerId: string;
        sellerName: string;
      },
      initialOrderMessage?: string
    ): Promise<string | null> => {
      if (!activeUid) {
        setView('account');
        showToast('Sign in or enter Demo Account to chat with sellers.');
        return null;
      }
      if (target.sellerId === activeUid) {
        showToast('That’s your own listing.');
        return null;
      }

      // Use local demo thread when in Demo Mode OR when messaging a sample listing
      if (demoMode || target.listingId.startsWith('sample-')) {
        return createLocalConversation(target, initialOrderMessage);
      }

      const convId = buildConversationId(user!.uid, target.sellerId, target.listingId);
      const convRef = doc(db, 'conversations', convId);

      try {
        const existing = await getDoc(convRef);
        const buyerName = (
          profile?.displayName ||
          user!.displayName ||
          user!.email?.split('@')[0] ||
          'Student'
        ).slice(0, BLUEPRINT_LIMITS.maxDisplayName);

        if (!existing.exists()) {
          await setDoc(convRef, {
            id: convId,
            listingId: target.listingId,
            listingTitle: target.title.slice(0, BLUEPRINT_LIMITS.maxTitle),
            listingPrice: target.price,
            listingImageKey: target.imageKey,
            buyerId: user!.uid,
            buyerName,
            sellerId: target.sellerId,
            sellerName: target.sellerName.slice(0, BLUEPRINT_LIMITS.maxDisplayName),
            lastMessageText: initialOrderMessage ? initialOrderMessage.slice(0, BLUEPRINT_LIMITS.maxLastMessage) : '',
            lastMessageSenderId: initialOrderMessage ? user!.uid : '',
            lastOfferAmount: 0,
            unreadFor: initialOrderMessage ? target.sellerId : '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        if (initialOrderMessage) {
          const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          const batch = writeBatch(db);
          batch.set(doc(db, 'conversations', convId, 'messages', msgId), {
            id: msgId,
            senderId: user!.uid,
            senderName: buyerName,
            text: initialOrderMessage.slice(0, BLUEPRINT_LIMITS.maxMessageText),
            kind: 'order',
            offerAmount: 0,
            createdAt: serverTimestamp(),
          });
          batch.update(convRef, {
            lastMessageText: initialOrderMessage.slice(0, BLUEPRINT_LIMITS.maxLastMessage),
            lastMessageSenderId: user!.uid,
            lastOfferAmount: 0,
            unreadFor: target.sellerId,
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
        }

        return convId;
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.WRITE, `conversations/${convId}`);
        } catch (wrapped) {
          showToast(parseFirestoreUserMessage(wrapped));
        }
        return null;
      }
    },
    [activeUid, demoMode, createLocalConversation, profile, showToast, user]
  );

  const handleMessageSeller = useCallback(
    async (item: CatalogItem) => {
      const convId = await ensureConversation({
        listingId: item.id,
        title: item.title,
        price: item.price,
        imageKey: item.imageKey,
        sellerId: item.sellerId,
        sellerName: item.sellerName,
      });
      if (convId) {
        setActiveConversationId(convId);
        setView('messages');
      }
    },
    [ensureConversation]
  );

  const handleContactOrderSeller = useCallback(
    async (target: {
      listingId: string;
      title: string;
      price: number;
      imageKey: ImageKey;
      sellerId: string;
      sellerName: string;
    }) => {
      const convId = await ensureConversation(target);
      if (convId) {
        setActiveConversationId(convId);
        setView('messages');
      }
    },
    [ensureConversation]
  );

  const handleEnsureOrderChats = useCallback(
    async (
      targets: {
        listingId: string;
        title: string;
        price: number;
        imageKey: ImageKey;
        sellerId: string;
        sellerName: string;
      }[]
    ) => {
      for (const target of targets) {
        await ensureConversation(
          target,
          `Hi ${target.sellerName}! I just placed an order for "${target.title}". Where and when on campus should we meet to exchange it?`
        );
      }
    },
    [ensureConversation]
  );

  const handlePlaceDemoOrder = useCallback(
    (
      orderWithItems: DemoOrderWithItems,
      sellerTargets: {
        listingId: string;
        title: string;
        price: number;
        imageKey: ImageKey;
        sellerId: string;
        sellerName: string;
      }[]
    ) => {
      setDemoPurchases((prev) => [orderWithItems, ...prev]);
      sellerTargets.forEach((target) => {
        createLocalConversation(
          target,
          `Hi ${target.sellerName}! I just placed an order for "${target.title}". Where and when on campus should we meet to exchange it?`
        );
      });
    },
    [createLocalConversation]
  );

  const handleContactOrderLineSeller = useCallback(
    async (line: OrderLineItem) => {
      if (!line.sellerId) return;
      await handleContactOrderSeller({
        listingId: line.productId,
        title: line.title,
        price: line.price,
        imageKey: line.imageKey,
        sellerId: line.sellerId,
        sellerName: line.sellerName || 'Seller',
      });
    },
    [handleContactOrderSeller]
  );

  const handleMarkNotificationRead = useCallback(
    async (notifId: string) => {
      if (demoMode || notifId.startsWith('ntf_demo_')) {
        setDemoNotifications((prev) =>
          prev.map((n) => (n.id === notifId ? { ...n, read: true } : n))
        );
        return;
      }
      try {
        await updateDoc(doc(db, 'notifications', notifId), {
          read: true,
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `notifications/${notifId}`);
      }
    },
    [demoMode]
  );

  const handleDeleteNotification = useCallback(
    async (notifId: string) => {
      if (demoMode || notifId.startsWith('ntf_demo_')) {
        setDemoNotifications((prev) => prev.filter((n) => n.id !== notifId));
        return;
      }
      try {
        await deleteDoc(doc(db, 'notifications', notifId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `notifications/${notifId}`);
      }
    },
    [demoMode]
  );

  const handleOpenNotificationChat = useCallback(
    async (notif: NotificationRecord) => {
      if (!notif.read) {
        void handleMarkNotificationRead(notif.id);
      }
      if (demoMode || notif.id.startsWith('ntf_demo_')) {
        const match = demoConversations.find((c) => c.listingId === notif.listingId);
        if (match) {
          setActiveConversationId(match.id);
          setView('messages');
          return;
        }
        const convId = `demo_conv_${sanitizeIdSegment(notif.listingId)}`;
        setDemoConversations((prev) => [
          {
            id: convId,
            listingId: notif.listingId,
            listingTitle: notif.listingTitle,
            listingPrice: notif.amount,
            listingImageKey: notif.listingImageKey,
            buyerId: notif.senderId,
            buyerName: notif.senderName,
            sellerId: DEMO_USER_ID,
            sellerName: demoProfile.displayName,
            lastMessageText: notif.message.slice(0, BLUEPRINT_LIMITS.maxLastMessage),
            lastMessageSenderId: notif.senderId,
            lastOfferAmount: 0,
            unreadFor: '',
          },
          ...prev,
        ]);
        setActiveConversationId(convId);
        setView('messages');
        return;
      }
      const convId = buildConversationId(notif.senderId, notif.recipientId, notif.listingId);
      setActiveConversationId(convId);
      setView('messages');
    },
    [handleMarkNotificationRead, demoMode, demoConversations, demoProfile.displayName]
  );

  const handleOpenSaleChat = useCallback(
    (sale: DemoSaleRecord) => {
      const existing = demoConversations.find(
        (c) => c.listingId === sale.listingId || c.buyerId === sale.buyerId
      );
      if (existing) {
        setActiveConversationId(existing.id);
        setView('messages');
        return;
      }
      const convId = `demo_sale_${sanitizeIdSegment(sale.id)}`;
      setDemoConversations((prev) => [
        {
          id: convId,
          listingId: sale.listingId,
          listingTitle: sale.listingTitle,
          listingPrice: sale.amount,
          listingImageKey: sale.listingImageKey,
          buyerId: sale.buyerId,
          buyerName: sale.buyerName,
          sellerId: DEMO_USER_ID,
          sellerName: demoProfile.displayName,
          lastMessageText: `Order ${sale.orderId} · Open chat to arrange the handover.`,
          lastMessageSenderId: sale.buyerId,
          lastOfferAmount: 0,
          unreadFor: '',
        },
        ...prev,
      ]);
      setView('messages');
      setActiveConversationId(convId);
    },
    [demoConversations, demoProfile.displayName]
  );

  const handleCreateDemoListing = useCallback((listing: StudentListing) => {
    setDemoListings((prev) => [listing, ...prev]);
    setPhotoVersion((v) => v + 1);
  }, []);

  const handleUpdateListingStatus = useCallback(
    async (listingId: string, status: ListingStatus) => {
      if (listingId.startsWith('sample-')) {
        setDemoListings((prev) =>
          prev.map((lst) => (lst.id === listingId ? { ...lst, status } : lst))
        );
        if (selectedProduct?.id === listingId) {
          setSelectedProduct((prev) => (prev ? { ...prev, status } : null));
        }
        showToast(status === 'sold' ? 'Marked as Sold.' : 'Marked as Available.');
        return;
      }
      try {
        await updateDoc(doc(db, 'listings', listingId), {
          status,
          updatedAt: serverTimestamp(),
        });
        await loadListings();
        if (selectedProduct?.id === listingId) {
          setSelectedProduct((prev) => (prev ? { ...prev, status } : null));
        }
        showToast(status === 'sold' ? 'Marked as Sold.' : 'Marked as Available.');
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.UPDATE, `listings/${listingId}`);
        } catch (wrapped) {
          showToast(parseFirestoreUserMessage(wrapped));
        }
      }
    },
    [loadListings, selectedProduct?.id, showToast]
  );

  const handleDeleteListing = useCallback(
    async (listingId: string) => {
      if (listingId.startsWith('sample-')) {
        removeListingImages(listingId);
        setPhotoVersion((v) => v + 1);
        setDemoListings((prev) => prev.filter((lst) => lst.id !== listingId));
        if (selectedProduct?.id === listingId) {
          setSelectedProduct(null);
          setView('shop');
        }
        showToast('Listing removed.');
        return;
      }
      try {
        await deleteDoc(doc(db, 'listings', listingId));
        removeListingImages(listingId);
        setPhotoVersion((v) => v + 1);
        await loadListings();
        if (selectedProduct?.id === listingId) {
          setSelectedProduct(null);
          setView('shop');
        }
        showToast('Listing deleted.');
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.DELETE, `listings/${listingId}`);
        } catch (wrapped) {
          showToast(parseFirestoreUserMessage(wrapped));
        }
      }
    },
    [loadListings, selectedProduct?.id, showToast]
  );

  const allListingsMerged = useMemo(() => {
    void photoVersion;
    const photoMap = readUploadedImagesMap();
    return [...listings, ...demoListings].map((lst) => ({
      ...lst,
      imageUrls: lst.imageUrls?.length ? lst.imageUrls : photoMap[lst.id],
    }));
  }, [listings, demoListings, photoVersion]);

  const allCatalog = useMemo(
    () => allListingsMerged.map(listingToCatalogItem),
    [allListingsMerged]
  );

  const myListings = useMemo(() => {
    if (!activeUid) return [];
    return allListingsMerged.filter((l) => l.sellerId === activeUid);
  }, [allListingsMerged, activeUid]);

  const wishlistedItems = useMemo(
    () => allCatalog.filter((item) => savedIds.includes(item.id)),
    [allCatalog, savedIds]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<CategoryId, number> = {
      clothing: 0,
      electronics: 0,
      stationery: 0,
      books: 0,
      bicycles: 0,
      dorm: 0,
    };
    allCatalog.forEach((item) => {
      counts[item.category] = (counts[item.category] || 0) + 1;
    });
    return counts;
  }, [allCatalog]);

  const filteredCatalog = useMemo(() => {
    const queryLower = searchQuery.trim().toLowerCase();
    const list = allCatalog.filter((item) => {
      if (hideSold && item.status === 'sold') return false;
      if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
      if (onlyWishlist && !savedIds.includes(item.id)) return false;
      if (queryLower) {
        const detailText = Object.values(item.details || {}).join(' ');
        const hay = `${item.title} ${item.category} ${item.description} ${detailText} ${item.sellerName}`.toLowerCase();
        if (!hay.includes(queryLower)) return false;
      }
      return true;
    });

    if (sortBy === 'price-asc') {
      return [...list].sort((a, b) => a.price - b.price);
    }
    if (sortBy === 'price-desc') {
      return [...list].sort((a, b) => b.price - a.price);
    }
    return list;
  }, [allCatalog, hideSold, onlyWishlist, savedIds, searchQuery, selectedCategory, sortBy]);

  const cartCount = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems]
  );

  // Always snap cleanly to the top when changing views (prevents chat/account jumping to bottom)
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [view]);

  const handleNavigate = (next: AppView) => {
    setView(next);
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  };

  const handleSelectCategory = (category: CategoryId) => {
    setSelectedCategory(category);
    setOnlyWishlist(false);
    setView('shop');
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  };

  const handleOpenProduct = (item: CatalogItem) => {
    setSelectedProduct(item);
    setView('product');
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  };

  const scrollToCatalog = () => {
    catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const showCatalogPage = view === 'home' || view === 'shop';

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-clip bg-transparent text-[#2B241E]">
      <AmbientBackdrop />

      <div className="relative z-10 flex min-h-screen flex-col">
        <Header
          currentView={view}
          onNavigate={handleNavigate}
          cartCount={cartCount}
          onOpenCart={() => setCartOpen(true)}
          unreadMessages={unreadMessages}
          unreadNotifications={unreadNotifications}
          bagBumpKey={bagBumpKey}
          bagBtnRef={bagBtnRef}
        />

        <main className="flex-1">
          {view === 'home' && (
            <section className="animate-view-switch mx-auto max-w-7xl px-4 pt-8 pb-10 sm:px-6 sm:pt-12 sm:pb-12 lg:px-8 lg:pt-14">
              <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
                <div className="flex flex-col justify-center lg:col-span-6">
                  <p className="text-xs font-semibold tracking-wider text-[#8C6A43] uppercase">
                    Campus Peer Marketplace
                  </p>
                  <h1 className="mt-3 font-display text-[clamp(2.25rem,4.5vw,3.75rem)] font-medium leading-[1.06] tracking-[-0.02em] text-[#2B241E] [text-wrap:balance]">
                    Buy and sell campus essentials, <em className="italic font-normal text-[#2F4A3A]">directly</em>.
                  </h1>
                  <p className="mt-4 max-w-lg text-[15px] leading-[1.68] text-[#65594E]">
                    A quieter, more reliable place for students to trade verified pre-owned gear—with honest condition details, private messaging, and zero outside clutter.
                  </p>

                  <div className="mt-7 flex flex-wrap items-center gap-3.5 sm:mt-8">
                    <RippleButton
                      onClick={scrollToCatalog}
                      className="btn-kinetic min-h-[44px] rounded-lg bg-[#2F4A3A] px-6 py-3 text-sm font-medium text-[#FCF9F4] hover:bg-[#23382C]"
                    >
                      Browse Shop
                    </RippleButton>
                    <button
                      type="button"
                      onClick={() => handleNavigate('sell')}
                      className="btn-ghost-kinetic min-h-[44px] rounded-lg border border-[#C7B9A5]/85 bg-[#FCF9F4] px-5 py-3 text-sm font-medium text-[#2B241E] hover:border-[#2F4A3A]"
                    >
                      Sell an item
                    </button>
                  </div>

                  {!activeUid && (
                    <button
                      type="button"
                      onClick={() => handleNavigate('account')}
                      className="mt-5 w-fit text-xs font-medium text-[#2F4A3A] underline decoration-[#2F4A3A]/40 underline-offset-4 transition-colors hover:decoration-[#2F4A3A]"
                    >
                      Sign in or try the Demo Student Account →
                    </button>
                  )}
                </div>

                {/* Tactile interactive category showcase replacing giant hero photograph */}
                <div className="lg:col-span-6">
                  <div className="relative">
                    <div
                      aria-hidden="true"
                      className="absolute -inset-2 -right-2.5 -bottom-2.5 rotate-[0.65deg] rounded-2xl border border-[#2B241E]/8 bg-[#E6DDCE]/75"
                    />
                    <div className="vellum-panel relative rounded-2xl p-4 sm:p-6">
                      <div className="mb-4 flex items-center justify-between border-b border-[#DDD3C4]/80 pb-3">
                        <p className="font-display text-base font-semibold text-[#2B241E]">
                          Explore by category
                        </p>
                        <button
                          type="button"
                          onClick={() => handleNavigate('shop')}
                          className="text-xs font-medium text-[#2F4A3A] hover:underline"
                        >
                          View all →
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                        {CATEGORIES.map((cat) => {
                          const meta = CATEGORY_META[cat.id];
                          const Icon = meta.icon;
                          const count = categoryCounts[cat.id] || 0;
                          return (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => handleSelectCategory(cat.id)}
                              className="btn-ghost-kinetic group flex flex-col justify-between rounded-xl border border-[#DDD3C4]/90 bg-[#FCF9F4] p-3.5 text-left transition-all duration-150 hover:border-[#2F4A3A]/55 hover:bg-[#FDFBF7] sm:p-4"
                            >
                              <div className="flex w-full items-start justify-between">
                                <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#DDD3C4]/80 bg-[#F4EFE6] text-[#2F4A3A] transition-colors group-hover:bg-[#2F4A3A] group-hover:text-[#FCF9F4]">
                                  <Icon className="h-4 w-4" strokeWidth={1.85} />
                                </span>
                                <ArrowUpRight className="h-3.5 w-3.5 text-[#86786A] opacity-60 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#2F4A3A] group-hover:opacity-100" />
                              </div>
                              <div className="mt-4">
                                <p className="font-display text-sm font-semibold text-[#2B241E]">
                                  {cat.label}
                                </p>
                                <p className="mt-0.5 line-clamp-1 text-[11px] text-[#86786A]">
                                  {meta.note}
                                </p>
                                <p className="mt-2 font-mono text-[11px] font-medium tabular-nums text-[#2F4A3A]">
                                  {count} {count === 1 ? 'listing' : 'listings'}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          )}

          {showCatalogPage && (
            <section
              ref={catalogSectionRef}
              className="animate-view-switch mx-auto max-w-7xl px-4 py-7 sm:px-6 sm:py-10 lg:px-8"
            >
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h2 className="font-display text-2xl font-semibold tracking-tight text-[#2B241E] sm:text-3xl">
                    {view === 'shop' ? 'Shop' : 'Latest on campus'}
                  </h2>
                  <p className="mt-1 text-sm text-[#65594E]">
                    Pre-owned goods listed directly by students, priced fairly in INR.
                  </p>
                </div>

                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#65594E]">
                  <input
                    type="checkbox"
                    checked={hideSold}
                    onChange={(e) => setHideSold(e.target.checked)}
                    className="h-4 w-4 rounded border-[#C7B9A5] accent-[#2F4A3A]"
                  />
                  Hide sold items
                </label>
              </div>

              <div className="vellum-panel mt-5 flex flex-col gap-3 rounded-xl px-3.5 py-3 sm:mt-6 sm:px-4 sm:py-3.5 lg:flex-row lg:items-center lg:justify-between">
                <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5 lg:pb-0">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategory('all');
                      setOnlyWishlist(false);
                    }}
                    className={`btn-tab-pill shrink-0 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-medium ${
                      selectedCategory === 'all' && !onlyWishlist
                        ? 'is-active bg-[#2F4A3A] text-white'
                        : 'text-[#65594E] hover:bg-[#ECE4D7] hover:text-[#2B241E]'
                    }`}
                  >
                    All
                  </button>
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setSelectedCategory(cat.id);
                        setOnlyWishlist(false);
                      }}
                      className={`btn-tab-pill shrink-0 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-medium ${
                        selectedCategory === cat.id && !onlyWishlist
                          ? 'is-active bg-[#2F4A3A] text-white'
                          : 'text-[#65594E] hover:bg-[#ECE4D7] hover:text-[#2B241E]'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setOnlyWishlist((prev) => !prev)}
                    className={`btn-tab-pill inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3.5 py-2 text-xs font-medium ${
                      onlyWishlist
                        ? 'is-active border-[#8E352E]/30 bg-[#8E352E]/10 text-[#8E352E]'
                        : 'border-transparent text-[#65594E] hover:bg-[#ECE4D7] hover:text-[#2B241E]'
                    }`}
                  >
                    <Heart className={`h-3.5 w-3.5 ${onlyWishlist ? 'fill-current' : ''}`} />
                    <span className="tabular-nums">Saved ({savedIds.length})</span>
                  </button>
                </div>

                <div className="flex items-center gap-2.5 sm:gap-3">
                  <div className="relative flex-1 sm:w-60 sm:flex-none">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#86786A]" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search items, brands..."
                      aria-label="Search listed items"
                      className="w-full rounded-lg border border-[#DDD3C4] bg-[#FCF9F4] py-2 pl-9 pr-3 text-sm text-[#2B241E]"
                    />
                  </div>
                  <select
                    aria-label="Sort products"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as 'featured' | 'price-asc' | 'price-desc')}
                    className="rounded-lg border border-[#DDD3C4] bg-[#FCF9F4] px-3 py-2 text-xs font-medium text-[#2B241E] hover:border-[#2F4A3A]"
                  >
                    <option value="featured">Newest</option>
                    <option value="price-asc">Low to high</option>
                    <option value="price-desc">High to low</option>
                  </select>
                </div>
              </div>

              {listingsLoading ? (
                <div className="mt-8 rounded-xl border border-[#DDD3C4] bg-[#FCF9F4] px-8 py-14 text-center text-sm text-[#65594E]">
                  Loading student listings...
                </div>
              ) : filteredCatalog.length > 0 ? (
                <div
                  key={`${selectedCategory}-${onlyWishlist}-${hideSold}-${sortBy}`}
                  className="animate-tab-panel mt-7 grid grid-cols-1 gap-x-6 gap-y-7 sm:mt-9 sm:grid-cols-2 sm:gap-x-7 sm:gap-y-9 lg:grid-cols-3"
                >
                  {filteredCatalog.map((item, idx) => (
                    <ProductCard
                      key={item.id}
                      item={item}
                      index={idx}
                      isSaved={savedIds.includes(item.id)}
                      onToggleSave={handleToggleSave}
                      onQuickView={(selected) => setQuickViewItem(selected)}
                      isOwnListing={Boolean(activeUid && item.sellerId === activeUid)}
                      onSelect={handleOpenProduct}
                      onAddToCart={(selected, originEl) => handleAddToCart(selected, undefined, originEl)}
                      onMessageSeller={(selected) => void handleMessageSeller(selected)}
                    />
                  ))}
                </div>
              ) : (
                <div className="mt-9 rounded-xl border border-[#DDD3C4] bg-[#FCF9F4] px-8 py-14 text-center shadow-[0_12px_28px_-16px_rgba(43,36,30,0.12)]">
                  <p className="font-display text-lg font-semibold text-[#2B241E]">
                    {onlyWishlist
                      ? 'Your wishlist is empty'
                      : allListingsMerged.length === 0
                      ? 'No student items listed yet'
                      : 'Nothing matched your filter'}
                  </p>
                  <p className="mx-auto mt-2 max-w-md text-sm text-[#65594E]">
                    {onlyWishlist
                      ? 'Tap the heart on any listing to save it here for later.'
                      : allListingsMerged.length === 0
                      ? 'Be the first to sell a textbook, gadget, hoodie, or cycle you own on campus.'
                      : 'Try clearing your search or picking another category.'}
                  </p>
                  <div className="mt-6 flex flex-wrap justify-center gap-3">
                    {!onlyWishlist && (
                      <RippleButton
                        onClick={() => handleNavigate('sell')}
                        className="btn-kinetic rounded-lg bg-[#2F4A3A] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#23382C]"
                      >
                        List an item
                      </RippleButton>
                    )}
                    {(onlyWishlist || searchQuery || selectedCategory !== 'all' || hideSold) && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setSelectedCategory('all');
                          setOnlyWishlist(false);
                          setHideSold(false);
                        }}
                        className="btn-ghost-kinetic rounded-lg border border-[#DDD3C4] bg-[#FCF9F4] px-5 py-2.5 text-sm font-medium text-[#2B241E] hover:border-[#2F4A3A]"
                      >
                        Show all items
                      </button>
                    )}
                  </div>
                </div>
              )}
            </section>
          )}

          {view === 'home' && (
            <section className="mx-auto mt-10 max-w-7xl px-4 sm:mt-12 sm:px-6 lg:px-8">
              <div className="vellum-panel grid grid-cols-1 gap-7 rounded-2xl p-6 sm:p-8 md:grid-cols-3 md:gap-8 md:p-10">
                <div>
                  <MessageSquare className="h-5 w-5 text-[#2F4A3A]" />
                  <h3 className="mt-3 font-display text-lg font-medium text-[#2B241E]">
                    Private conversations
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#65594E]">
                    Ask questions, negotiate fairly, and decide where to meet—without sharing personal phone numbers.
                  </p>
                </div>
                <div className="md:border-l md:border-[#DDD3C4]/80 md:pl-8">
                  <Bell className="h-5 w-5 text-[#2F4A3A]" />
                  <h3 className="mt-3 font-display text-lg font-medium text-[#2B241E]">
                    Prompt order alerts
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#65594E]">
                    Orders appear straight in your account so buyers and sellers can coordinate handovers effortlessly.
                  </p>
                </div>
                <div className="md:border-l md:border-[#DDD3C4]/80 md:pl-8">
                  <ShieldCheck className="h-5 w-5 text-[#2F4A3A]" />
                  <h3 className="mt-3 font-display text-lg font-medium text-[#2B241E]">
                    Honest specifications
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#65594E]">
                    Every category gathers practical details alongside real seller photos, so you know what to expect.
                  </p>
                </div>
              </div>
            </section>
          )}

          {view === 'product' && selectedProduct && (
            <div className="animate-view-switch">
              <ProductDetailView
                item={selectedProduct}
                isOwnListing={Boolean(activeUid && selectedProduct.sellerId === activeUid)}
                isSaved={savedIds.includes(selectedProduct.id)}
                onToggleSave={handleToggleSave}
                onBack={() => setView('shop')}
                onAddToCart={handleAddToCart}
                onMessageSeller={(item) => void handleMessageSeller(item)}
                onUpdateStatus={handleUpdateListingStatus}
                onDeleteListing={handleDeleteListing}
              />
            </div>
          )}

          {view === 'sell' && (
            <div className="animate-view-switch">
              <SellListingView
                user={user}
                isDemo={demoMode}
                demoProfile={demoProfile}
                onSignIn={handleSignIn}
                onEnterDemo={handleEnterDemo}
                onCreateDemoListing={handleCreateDemoListing}
                onCreated={async () => {
                  setPhotoVersion((v) => v + 1);
                  if (!demoMode) await loadListings();
                  showToast('Your listing is live on Shop.');
                  setView('shop');
                }}
              />
            </div>
          )}

          {view === 'messages' && (
            <div className="animate-view-switch">
              <MessagesView
                user={user}
                isDemo={demoMode}
                activeUserId={activeUid}
                conversations={conversations}
                activeConversationId={activeConversationId}
                demoMessagesMap={demoMessagesMap}
                onSelectConversation={setActiveConversationId}
                onSendDemoMessage={handleSendDemoMessage}
                onMarkDemoRead={handleMarkDemoRead}
                onSignIn={handleSignIn}
                onEnterDemo={handleEnterDemo}
                onBrowseShop={() => handleNavigate('shop')}
              />
            </div>
          )}

          {view === 'account' && (
            <div className="animate-view-switch">
              <AccountView
                user={user}
                isDemo={demoMode}
                profile={activeProfile}
                myListings={myListings}
                wishlistedItems={wishlistedItems}
                notifications={activeNotifications}
                demoPurchases={demoPurchases}
                demoSales={demoSales}
                onSignIn={handleSignIn}
                onSignOut={handleSignOut}
                onEnterDemo={handleEnterDemo}
                onExitDemo={handleExitDemo}
                onProfileSaved={(next) => {
                  if (demoMode) {
                    setDemoProfile(next);
                  } else {
                    setProfile(next);
                  }
                }}
                onUpdateListingStatus={handleUpdateListingStatus}
                onDeleteListing={handleDeleteListing}
                onToggleSave={handleToggleSave}
                onOpenProduct={handleOpenProduct}
                onMarkNotificationRead={handleMarkNotificationRead}
                onDeleteNotification={handleDeleteNotification}
                onOpenNotificationChat={handleOpenNotificationChat}
                onContactOrderSeller={handleContactOrderLineSeller}
                onOpenSaleChat={handleOpenSaleChat}
                onGoSell={() => handleNavigate('sell')}
                onGoShop={() => handleNavigate('shop')}
              />
            </div>
          )}
        </main>

        <Footer onNavigate={handleNavigate} onSelectCategory={handleSelectCategory} />
      </div>

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        items={cartItems}
        user={user}
        isDemo={demoMode}
        activeUserId={activeUid}
        profile={activeProfile}
        onSignIn={handleSignIn}
        onEnterDemo={handleEnterDemo}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveCartItem}
        onClearCart={handleClearCart}
        onViewOrders={() => handleNavigate('account')}
        onContactOrderSeller={handleContactOrderSeller}
        onEnsureOrderChats={handleEnsureOrderChats}
        onPlaceDemoOrder={handlePlaceDemoOrder}
        onOrderPlaced={() => {
          showToast('Order placed — the seller has been notified.');
        }}
      />

      <QuickViewModal
        item={quickViewItem}
        isSaved={Boolean(quickViewItem && savedIds.includes(quickViewItem.id))}
        isOwnListing={Boolean(activeUid && quickViewItem?.sellerId === activeUid)}
        onClose={() => setQuickViewItem(null)}
        onToggleSave={handleToggleSave}
        onAddToCart={handleAddToCart}
        onOpenFullPage={handleOpenProduct}
        onMessageSeller={(item) => void handleMessageSeller(item)}
      />

      <FlyingCartOverlay items={flyingItems} />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="animate-toast-up fixed bottom-6 left-1/2 z-50 rounded-lg bg-[#2B241E] px-4 py-2.5 text-sm font-medium text-white shadow-[0_12px_28px_-10px_rgba(43,36,30,0.45)]"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <QuadMarketApp />
      <Analytics />
    </ErrorBoundary>
  );
}
