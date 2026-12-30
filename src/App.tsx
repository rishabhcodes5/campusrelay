import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Heart, Search } from 'lucide-react';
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
import {
  fetchUserProfileFromFirestore,
  formatAuthErrorMessage,
  isGoogleAuthUser,
  isProfileComplete,
} from './lib/authHelpers';
import { readUploadedImagesMap, removeListingImages } from './lib/listingImages';
import { AmbientBackdrop } from './components/AmbientBackdrop';
import { CompleteProfileModal } from './components/CompleteProfileModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { IntroSplash } from './components/IntroSplash';
import { MobileBottomNav } from './components/MobileBottomNav';
import { ToggleSwitch } from './components/ToggleSwitch';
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
  CampusFaqSection,
  CampusMeetupBanner,
  ExchangeMetricsAndSteps,
} from './components/HomeEditorialSections';
import { SAMPLE_STUDENT_LISTINGS } from './data/demoMarketplace';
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
  const [profileChecked, setProfileChecked] = useState(false);
  const [pendingProfileSetup, setPendingProfileSetup] = useState(false);
  const authSeqRef = useRef(0);

  const [sampleListings, setSampleListings] = useState<StudentListing[]>(SAMPLE_STUDENT_LISTINGS);
  const [localConversations, setLocalConversations] = useState<ConversationRecord[]>([]);
  const [localMessagesMap, setLocalMessagesMap] = useState<Record<string, ChatMessageRecord[]>>({});

  const [showIntro, setShowIntro] = useState(true);
  const [siteMounted, setSiteMounted] = useState(false);
  const [view, setView] = useState<AppView>('home');
  const [selectedProduct, setSelectedProduct] = useState<CatalogItem | null>(null);
  const [quickViewItem, setQuickViewItem] = useState<CatalogItem | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<CategoryId | 'all'>('all');
  const [categorySlideDir, setCategorySlideDir] = useState<'right' | 'left'>('right');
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

  const activeUid = user?.uid ?? null;

  const showToast = useCallback((message: string) => {
    const safeMsg = typeof message === 'string' ? message : 'Something went wrong. Please try again.';
    setToast(safeMsg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(''), 2800);
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      const seq = ++authSeqRef.current;
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setProfile(null);
        setProfileChecked(true);
        setPendingProfileSetup(false);
        setCartItems(readGuestCart());
        setSavedIds(readLocalWishlist());
        setBuyerConvs([]);
        setSellerConvs([]);
        setNotifications([]);
        return;
      }

      setProfileChecked(false);
      setPendingProfileSetup(false);

      const profileResult = await fetchUserProfileFromFirestore(nextUser.uid);
      if (authSeqRef.current !== seq) return;

      if (profileResult.error) {
        setProfile(null);
        setPendingProfileSetup(false);
        setProfileChecked(true);
        showToast(profileResult.error);
        return;
      }

      if (profileResult.profile && isProfileComplete(profileResult.profile)) {
        setProfile(profileResult.profile);
        setPendingProfileSetup(false);
      } else if (isGoogleAuthUser(nextUser)) {
        setProfile(profileResult.profile);
        setPendingProfileSetup(true);
      } else {
        setProfile(profileResult.profile);
        setPendingProfileSetup(false);
      }
      setProfileChecked(true);
    });
    return unsubscribe;
  }, [showToast]);

  useEffect(() => {
    if (!authReady || !user || !profileChecked || pendingProfileSetup) return;
    let cancelled = false;

    const loadPrivateData = async () => {
      try {
        const cartPath = `users/${user.uid}/cartItems`;
        const cartSnap = await getDocs(
          query(collection(db, cartPath), where('userId', '==', user.uid), limit(30))
        );
        if (cancelled) return;
        const dbItems = cartSnap.docs.map((d) => d.data() as CartEntry);
        if (dbItems.length > 0) {
          setCartItems(dbItems);
        } else {
          setCartItems(readGuestCart());
        }
      } catch (err) {
        console.error('Cart load error:', err);
        if (!cancelled) setCartItems(readGuestCart());
      }

      try {
        const wishPath = `users/${user.uid}/wishlist`;
        const wishSnap = await getDocs(
          query(collection(db, wishPath), where('userId', '==', user.uid), limit(50))
        );
        if (cancelled) return;
        const ids = wishSnap.docs.map((d) => d.id);
        setSavedIds(ids);
        writeLocalWishlist(ids);
      } catch (err) {
        console.error('Wishlist load error:', err);
        if (!cancelled) setSavedIds(readLocalWishlist());
      }
    };

    void loadPrivateData();
    return () => {
      cancelled = true;
    };
  }, [authReady, user?.uid, profileChecked, pendingProfileSetup]);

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

  useEffect(() => {
    if (!authReady || !user || !profileChecked || pendingProfileSetup) return;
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
        console.error('Buyer conversations error:', err);
      }
    );

    const unsubSeller = onSnapshot(
      qSeller,
      (snap) => {
        setSellerConvs(snap.docs.map((d) => d.data() as ConversationRecord));
      },
      (err) => {
        console.error('Seller conversations error:', err);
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
        console.error('Notifications error:', err);
      }
    );

    return () => {
      unsubBuyer();
      unsubSeller();
      unsubNotifs();
    };
  }, [authReady, user?.uid, profileChecked, pendingProfileSetup]);

  const conversations = useMemo(() => {
    const map = new Map<string, ConversationRecord>();
    [...buyerConvs, ...sellerConvs].forEach((c) => map.set(c.id, c));
    const localThreads = localConversations.filter(
      (c) => user && (c.buyerId === user.uid || c.sellerId === user.uid)
    );
    localThreads.forEach((c) => map.set(c.id, c));

    return Array.from(map.values()).sort((a, b) => {
      const at = (a.updatedAt as { seconds?: number } | undefined)?.seconds ?? 0;
      const bt = (b.updatedAt as { seconds?: number } | undefined)?.seconds ?? 0;
      return bt - at;
    });
  }, [buyerConvs, sellerConvs, localConversations, user]);

  const unreadMessages = useMemo(() => {
    if (!activeUid) return 0;
    return conversations.filter((c) => c.unreadFor === activeUid).length;
  }, [conversations, activeUid]);

  const unreadNotifications = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const handleSignIn = useCallback(async () => {
    try {
      const credential = await signInWithPopup(auth, googleProvider);
      const profileResult = await fetchUserProfileFromFirestore(credential.user.uid);
      if (profileResult.error) {
        showToast(profileResult.error);
      } else if (profileResult.profile && isProfileComplete(profileResult.profile)) {
        showToast('Welcome back.');
      }
    } catch (err) {
      showToast(formatAuthErrorMessage(err, 'google'));
    }
  }, [showToast]);

  const handleSignOut = useCallback(async () => {
    await signOut(auth);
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
          id: entry.id,
          userId: user.uid,
          productId: entry.productId,
          source: entry.source,
          title: entry.title.slice(0, BLUEPRINT_LIMITS.maxTitle),
          category: entry.category,
          price: entry.price,
          quantity: entry.quantity,
          variant: (entry.variant || '').slice(0, BLUEPRINT_LIMITS.maxVariant),
          imageKey: entry.imageKey,
          sellerId: (entry.sellerId || '').slice(0, BLUEPRINT_LIMITS.maxId),
          sellerName: (entry.sellerName || '').slice(0, BLUEPRINT_LIMITS.maxDisplayName),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        console.error('Cart save error:', err);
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
          const coverUrl = item.imageUrls?.[0];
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
            ...(coverUrl ? { imageUrl: coverUrl } : {}),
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

  const handleSendLocalMessage = useCallback(
    (
      convId: string,
      kind: 'text' | 'offer' | 'meetup' | 'order',
      text: string,
      offerAmount: number
    ) => {
      if (!user) return;
      const senderName = profile?.displayName || user.displayName || 'You';
      const msg: ChatMessageRecord = {
        id: `lmsg_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        senderId: user.uid,
        senderName,
        text,
        kind,
        offerAmount,
      };
      setLocalMessagesMap((prev) => ({
        ...prev,
        [convId]: [...(prev[convId] || []), msg],
      }));
      setLocalConversations((prev) =>
        prev.map((c) =>
          c.id === convId
            ? {
                ...c,
                lastMessageText: text.slice(0, BLUEPRINT_LIMITS.maxLastMessage),
                lastMessageSenderId: user.uid,
                lastOfferAmount: offerAmount > 0 ? offerAmount : c.lastOfferAmount,
                unreadFor: '',
              }
            : c
        )
      );
    },
    [user, profile?.displayName]
  );

  const handleMarkLocalRead = useCallback((convId: string) => {
    setLocalConversations((prev) =>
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
      if (!user) return null;
      const convId = `local_conv_${sanitizeIdSegment(user.uid)}_${sanitizeIdSegment(target.listingId)}`.slice(0, 120);
      const buyerName = profile?.displayName || user.displayName || 'Student';

      setLocalConversations((prev) => {
        const exists = prev.find((c) => c.id === convId || (c.listingId === target.listingId && c.buyerId === user.uid));
        if (exists) {
          return prev.map((c) =>
            c.id === exists.id && initialOrderMessage
              ? { ...c, lastMessageText: initialOrderMessage.slice(0, BLUEPRINT_LIMITS.maxLastMessage), lastMessageSenderId: user.uid }
              : c
          );
        }
        const created: ConversationRecord = {
          id: convId,
          listingId: target.listingId,
          listingTitle: target.title.slice(0, BLUEPRINT_LIMITS.maxTitle),
          listingPrice: target.price,
          listingImageKey: target.imageKey,
          buyerId: user.uid,
          buyerName,
          sellerId: target.sellerId,
          sellerName: target.sellerName.slice(0, BLUEPRINT_LIMITS.maxDisplayName),
          lastMessageText: initialOrderMessage
            ? initialOrderMessage.slice(0, BLUEPRINT_LIMITS.maxLastMessage)
            : '',
          lastMessageSenderId: initialOrderMessage ? user.uid : '',
          lastOfferAmount: 0,
          unreadFor: '',
        };
        return [created, ...prev];
      });

      if (initialOrderMessage) {
        const msg: ChatMessageRecord = {
          id: `lmsg_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          senderId: user.uid,
          senderName: buyerName,
          text: initialOrderMessage,
          kind: 'order',
          offerAmount: 0,
        };
        setLocalMessagesMap((prev) => ({
          ...prev,
          [convId]: [...(prev[convId] || []), msg],
        }));
      }

      return convId;
    },
    [user, profile?.displayName]
  );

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
      if (!user) {
        setView('account');
        showToast('Sign in to chat with sellers.');
        return null;
      }
      if (target.sellerId === user.uid) {
        showToast('That’s your own listing.');
        return null;
      }

      if (target.listingId.startsWith('sample-')) {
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
    [createLocalConversation, profile, showToast, user]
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

  const handleMarkNotificationRead = useCallback(async (notifId: string) => {
    try {
      await updateDoc(doc(db, 'notifications', notifId), {
        read: true,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `notifications/${notifId}`);
    }
  }, []);

  const handleDeleteNotification = useCallback(async (notifId: string) => {
    try {
      await deleteDoc(doc(db, 'notifications', notifId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `notifications/${notifId}`);
    }
  }, []);

  const handleOpenNotificationChat = useCallback(
    async (notif: NotificationRecord) => {
      if (!notif.read) {
        void handleMarkNotificationRead(notif.id);
      }
      const convId = buildConversationId(notif.senderId, notif.recipientId, notif.listingId);
      setActiveConversationId(convId);
      setView('messages');
    },
    [handleMarkNotificationRead]
  );

  const handleUpdateListingStatus = useCallback(
    async (listingId: string, status: ListingStatus) => {
      if (listingId.startsWith('sample-')) {
        setSampleListings((prev) =>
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
        setSampleListings((prev) => prev.filter((lst) => lst.id !== listingId));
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
    return [...listings, ...sampleListings].map((lst) => ({
      ...lst,
      imageUrls: lst.imageUrls?.length ? lst.imageUrls : photoMap[lst.id],
    }));
  }, [listings, sampleListings, photoVersion]);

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

  const filteredCatalog = useMemo(() => {
    const queryLower = searchQuery.trim().toLowerCase();
    const list = allCatalog.filter((item) => {
      if (hideSold && item.status === 'sold') return false;
      if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
      if (onlyWishlist && !savedIds.includes(item.id)) return false;
      if (queryLower) {
        const detailText = Object.values(item.details || {}).join(' ');
        const hay = `${item.title} ${item.category} ${item.description} ${detailText} ${item.sellerName} ${item.campusLocation}`.toLowerCase();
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

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [view]);

  const handleNavigate = (next: AppView) => {
    setView(next);
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  };

  const getCategoryOrderIndex = (cat: CategoryId | 'all' | 'saved') => {
    if (cat === 'all') return 0;
    if (cat === 'saved') return CATEGORIES.length + 1;
    const idx = CATEGORIES.findIndex((c) => c.id === cat);
    return idx === -1 ? 0 : idx + 1;
  };

  const switchCategoryTab = (next: CategoryId | 'all' | 'saved') => {
    const currentKey: CategoryId | 'all' | 'saved' = onlyWishlist ? 'saved' : selectedCategory;
    if (next === currentKey && next !== 'saved') return;
    const prevIdx = getCategoryOrderIndex(currentKey);
    const nextIdx = getCategoryOrderIndex(next);
    setCategorySlideDir(nextIdx >= prevIdx ? 'right' : 'left');
    if (next === 'saved') {
      setOnlyWishlist((prev) => !prev);
    } else {
      setSelectedCategory(next);
      setOnlyWishlist(false);
    }
  };

  const handleSelectCategory = (category: CategoryId) => {
    switchCategoryTab(category);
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

  const handleIntroReveal = useCallback(() => {
    setSiteMounted(true);
  }, []);

  const handleIntroDone = useCallback(() => {
    setShowIntro(false);
  }, []);

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-clip bg-[#F4EFE6] text-[#2B241E]">
      {showIntro && (
        <IntroSplash onReveal={handleIntroReveal} onDone={handleIntroDone} />
      )}

      {siteMounted && (
        <>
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

            <main
              className={`flex-1 ${
                view === 'home' || view === 'shop'
                  ? ''
                  : 'pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-12'
              }`}
            >
              {/* Preserved Centered Editorial Hero Section */}
              {view === 'home' && (
                <section className="animate-view-switch mx-auto max-w-4xl px-4 pt-10 pb-8 text-center sm:px-6 sm:pt-14 sm:pb-10 lg:px-8 lg:pt-16">
                  <p className="text-xs font-semibold tracking-[0.14em] text-[#8C6A43] uppercase">
                    Campus Peer Exchange
                  </p>
                  <h1 className="mt-3 font-display text-[clamp(2.35rem,5vw,4rem)] font-medium leading-[1.06] tracking-[-0.02em] text-[#2B241E] [text-wrap:balance]">
                    Pass on what you’ve <em className="italic font-normal text-[#2F4A3A]">outgrown</em>, find what’s <em className="italic font-normal text-[#2F4A3A]">next</em>.
                  </h1>
                  <p className="mx-auto mt-4 max-w-2xl text-[15px] leading-[1.7] text-[#65594E] sm:text-base">
                    <span className="font-brand font-bold tracking-[-0.02em] text-[#2B241E]">CampusRelay</span> connects students looking to pass along well-kept textbooks, gear, apparel, and everyday essentials directly within campus.
                  </p>

                  <div className="mt-7 flex flex-wrap items-center justify-center gap-3.5 sm:mt-8">
                    <RippleButton
                      onClick={scrollToCatalog}
                      className="btn-kinetic min-h-[44px] rounded-lg bg-[#2F4A3A] px-7 py-3 text-sm font-medium text-[#FCF9F4] hover:bg-[#23382C]"
                    >
                      Browse Shop
                    </RippleButton>
                    <button
                      type="button"
                      onClick={() => handleNavigate('sell')}
                      className="btn-ghost-kinetic min-h-[44px] rounded-lg border border-[#C7B9A5]/85 bg-[#FCF9F4] px-6 py-3 text-sm font-medium text-[#2B241E] hover:border-[#2F4A3A]"
                    >
                      Sell an item
                    </button>
                  </div>

                  {!user && (
                    <div className="mt-5">
                      <button
                        type="button"
                        onClick={() => handleNavigate('account')}
                        className="text-xs font-medium text-[#2F4A3A] underline decoration-[#2F4A3A]/40 underline-offset-4 transition-colors hover:decoration-[#2F4A3A]"
                      >
                        Sign in or create account →
                      </button>
                    </div>
                  )}
                </section>
              )}

              {/* Redesigned Catalog Showcase */}
              {showCatalogPage && (
                <section
                  ref={catalogSectionRef}
                  className="animate-view-switch mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8"
                >
                  <div className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                      <p className="text-xs font-semibold tracking-[0.14em] text-[#8C6A43] uppercase">
                        Student Noticeboard
                      </p>
                      <h2 className="mt-1.5 font-display text-2xl font-semibold tracking-tight text-[#2B241E] sm:text-3xl">
                        {view === 'shop' ? 'All Campus Listings' : 'Latest on campus'}
                      </h2>
                      <p className="mt-1 text-sm text-[#65594E]">
                        Pre-owned textbooks, electronics, apparel, and cycles listed by fellow students.
                      </p>
                    </div>
                    <ToggleSwitch
                      id="hide-sold-toggle"
                      checked={hideSold}
                      onChange={setHideSold}
                      label="Hide sold items"
                      compact
                    />
                  </div>

                  {/* Unified Architectural Filter & Search Toolbar */}
                  <div className="editorial-card mt-6 flex flex-col gap-3 p-3 sm:p-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5 lg:pb-0">
                      <button
                        type="button"
                        onClick={() => switchCategoryTab('all')}
                        className={`btn-tab-pill shrink-0 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-semibold ${
                          selectedCategory === 'all' && !onlyWishlist
                            ? 'is-active bg-[#2F4A3A] text-[#FCF9F4] shadow-sm'
                            : 'text-[#65594E] hover:bg-[#ECE4D7] hover:text-[#2B241E]'
                        }`}
                      >
                        All
                      </button>
                      {CATEGORIES.map((cat) => {
                        const active = selectedCategory === cat.id && !onlyWishlist;
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => switchCategoryTab(cat.id)}
                            className={`btn-tab-pill shrink-0 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-semibold ${
                              active
                                ? 'is-active bg-[#2F4A3A] text-[#FCF9F4] shadow-sm'
                                : 'text-[#65594E] hover:bg-[#ECE4D7] hover:text-[#2B241E]'
                            }`}
                          >
                            {cat.label}
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => switchCategoryTab('saved')}
                        className={`btn-tab-pill inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3.5 py-2 text-xs font-semibold ${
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
                        <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#86786A]" />
                        <input
                          type="search"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Search items, spots..."
                          aria-label="Search listed items"
                          className="min-h-[40px] w-full rounded-xl border border-[#DDD3C4] bg-[#F4EFE6]/70 py-2 pr-3 pl-9 text-base text-[#2B241E] sm:text-sm"
                        />
                      </div>
                      <select
                        aria-label="Sort products"
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value as 'featured' | 'price-asc' | 'price-desc')}
                        className="min-h-[40px] rounded-xl border border-[#DDD3C4] bg-[#F4EFE6]/70 px-3.5 py-2 text-xs font-semibold text-[#2B241E] hover:border-[#2F4A3A]"
                      >
                        <option value="featured">Newest</option>
                        <option value="price-asc">Price: Low to high</option>
                        <option value="price-desc">Price: High to low</option>
                      </select>
                    </div>
                  </div>

                  {listingsLoading ? (
                    <div className="editorial-card mt-8 px-8 py-14 text-center text-sm text-[#65594E]">
                      Loading student listings...
                    </div>
                  ) : filteredCatalog.length > 0 ? (
                    <div
                      key={`${selectedCategory}-${onlyWishlist}-${hideSold}-${sortBy}`}
                      className={`mt-7 grid grid-cols-2 gap-x-3.5 gap-y-5 sm:mt-10 sm:gap-x-7 sm:gap-y-9 ${
                        categorySlideDir === 'right'
                          ? 'animate-category-slide-right'
                          : 'animate-category-slide-left'
                      }`}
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
                    <div className="editorial-card mt-9 px-8 py-14 text-center">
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
                            className="btn-kinetic rounded-xl bg-[#2F4A3A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#23382C]"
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
                            className="btn-ghost-kinetic rounded-xl border border-[#DDD3C4] bg-[#FCF9F4] px-5 py-2.5 text-sm font-semibold text-[#2B241E] hover:border-[#2F4A3A]"
                          >
                            Show all items
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </section>
              )}

              {/* Aufrecht-inspired Contrast Banner, Metrics/Steps, and FAQ */}
              {view === 'home' && (
                <>
                  <CampusMeetupBanner onNavigate={handleNavigate} />
                  <ExchangeMetricsAndSteps />
                  <CampusFaqSection onNavigate={handleNavigate} />
                </>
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
                    onSignIn={handleSignIn}
                    onCreated={async () => {
                      setPhotoVersion((v) => v + 1);
                      await loadListings();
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
                    activeUserId={activeUid}
                    conversations={conversations}
                    activeConversationId={activeConversationId}
                    localMessagesMap={localMessagesMap}
                    onSelectConversation={setActiveConversationId}
                    onSendLocalMessage={handleSendLocalMessage}
                    onMarkLocalRead={handleMarkLocalRead}
                    onSignIn={handleSignIn}
                    onBrowseShop={() => handleNavigate('shop')}
                  />
                </div>
              )}

              {view === 'account' && (
                <div className="animate-view-switch">
                  <AccountView
                    user={user}
                    profile={profile}
                    myListings={myListings}
                    wishlistedItems={wishlistedItems}
                    notifications={notifications}
                    onSignIn={handleSignIn}
                    onSignOut={handleSignOut}
                    onProfileSaved={setProfile}
                    onUpdateListingStatus={handleUpdateListingStatus}
                    onDeleteListing={handleDeleteListing}
                    onToggleSave={handleToggleSave}
                    onOpenProduct={handleOpenProduct}
                    onMarkNotificationRead={handleMarkNotificationRead}
                    onDeleteNotification={handleDeleteNotification}
                    onOpenNotificationChat={handleOpenNotificationChat}
                    onContactOrderSeller={handleContactOrderLineSeller}
                    onGoSell={() => handleNavigate('sell')}
                    onGoShop={() => handleNavigate('shop')}
                  />
                </div>
              )}
            </main>

            {(view === 'home' || view === 'shop') && (
              <div className={view === 'shop' ? 'mt-12 sm:mt-16' : ''}>
                <Footer onNavigate={handleNavigate} onSelectCategory={handleSelectCategory} />
              </div>
            )}
          </div>

          <MobileBottomNav
            currentView={view}
            onNavigate={handleNavigate}
            unreadMessages={unreadMessages}
            unreadNotifications={unreadNotifications}
          />

          <CartDrawer
            open={cartOpen}
            onClose={() => setCartOpen(false)}
            items={cartItems}
            user={user}
            profile={profile}
            onSignIn={handleSignIn}
            onUpdateQty={handleUpdateQty}
            onRemoveItem={handleRemoveCartItem}
            onClearCart={handleClearCart}
            onViewOrders={() => handleNavigate('account')}
            onContactOrderSeller={handleContactOrderSeller}
            onEnsureOrderChats={handleEnsureOrderChats}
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

          {user && authReady && profileChecked && pendingProfileSetup && (
            <CompleteProfileModal
              user={user}
              existingProfile={profile}
              onComplete={(saved) => {
                setProfile(saved);
                setPendingProfileSetup(false);
                setProfileChecked(true);
                showToast('Account created. Welcome to CampusRelay.');
              }}
              onCancel={() => {
                setPendingProfileSetup(false);
                setProfile(null);
                setProfileChecked(true);
                showToast('Account setup canceled.');
              }}
            />
          )}

          {toast && (
            <div
              role="status"
              aria-live="polite"
              className="animate-toast-up fixed bottom-20 left-1/2 z-50 w-max max-w-[calc(100vw-2rem)] rounded-xl bg-[#2B241E] px-4 py-2.5 text-center text-sm font-medium text-white shadow-[0_12px_28px_-10px_rgba(43,36,30,0.45)] md:bottom-6"
            >
              {toast}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <QuadMarketApp />
    </ErrorBoundary>
  );
}
