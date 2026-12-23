import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Heart, MessageSquare, Search, ShieldCheck, ShoppingBag } from 'lucide-react';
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
import { STORE_CATALOG } from './data/storeCatalog';
import { AmbientBackdrop } from './components/AmbientBackdrop';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import {
  FlyingCartOverlay,
  RippleButton,
  TiltStage,
} from './components/MotionPrimitives';
import type { FlyingItem } from './components/MotionPrimitives';
import { ProductCard } from './components/ProductCard';
import { ProductDetailView } from './components/ProductDetailView';
import { ProductMedia } from './components/ProductMedia';
import { QuickViewModal } from './components/QuickViewModal';
import { CartDrawer } from './components/CartDrawer';
import { SellListingView } from './components/SellListingView';
import { MessagesView } from './components/MessagesView';
import { AccountView } from './components/AccountView';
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
  ConversationRecord,
  ListingStatus,
  StudentListing,
  UserProfile,
} from './types/marketplace';

const GUEST_CART_KEY = 'quadmarket_guest_cart_v1';
const SAVED_ITEMS_KEY = 'quadmarket_saved_items_v1';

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

function readSavedIds(): string[] {
  try {
    const raw = localStorage.getItem(SAVED_ITEMS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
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
    campusLocation: lst.campusLocation,
    sellerId: lst.sellerId,
    sellerName: lst.sellerName,
    negotiable: lst.negotiable,
    status: lst.status,
  };
}

function QuadMarketApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  const [view, setView] = useState<AppView>('home');
  const [selectedProduct, setSelectedProduct] = useState<CatalogItem | null>(null);
  const [quickViewItem, setQuickViewItem] = useState<CatalogItem | null>(null);

  const [selectedCategory, setSelectedCategory] = useState<CategoryId | 'all'>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'store' | 'resale'>('all');
  const [onlySaved, setOnlySaved] = useState(false);
  const [savedIds, setSavedIds] = useState<string[]>(() => readSavedIds());
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'price-desc'>('featured');

  const [listings, setListings] = useState<StudentListing[]>([]);
  const [listingsLoading, setListingsLoading] = useState(true);

  const [cartItems, setCartItems] = useState<CartEntry[]>(() => readGuestCart());
  const [cartOpen, setCartOpen] = useState(false);

  const [flyingItems, setFlyingItems] = useState<FlyingItem[]>([]);
  const [bagBumpKey, setBagBumpKey] = useState(0);
  const bagBtnRef = useRef<HTMLDivElement | null>(null);
  const flySeqRef = useRef(0);

  const [buyerConvs, setBuyerConvs] = useState<ConversationRecord[]>([]);
  const [sellerConvs, setSellerConvs] = useState<ConversationRecord[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);

  const [toast, setToast] = useState<string>('');
  const toastTimerRef = useRef<number | null>(null);
  const catalogSectionRef = useRef<HTMLElement | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(''), 2600);
  }, []);

  const handleToggleSave = useCallback(
    (itemId: string) => {
      setSavedIds((prev) => {
        const exists = prev.includes(itemId);
        const next = exists ? prev.filter((id) => id !== itemId) : [...prev, itemId];
        try {
          localStorage.setItem(SAVED_ITEMS_KEY, JSON.stringify(next));
        } catch {
          // Ignore storage issues
        }
        showToast(exists ? 'Removed from saved items.' : 'Saved to your wishlist.');
        return next;
      });
    },
    [showToast]
  );

  // Auth readiness gate
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        setProfile(null);
        setCartItems(readGuestCart());
        setBuyerConvs([]);
        setSellerConvs([]);
        return;
      }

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

    return () => {
      unsubBuyer();
      unsubSeller();
    };
  }, [authReady, user?.uid]);

  const conversations = useMemo(() => {
    const map = new Map<string, ConversationRecord>();
    [...buyerConvs, ...sellerConvs].forEach((c) => map.set(c.id, c));
    return Array.from(map.values()).sort((a, b) => {
      const at = (a.updatedAt as { seconds?: number } | undefined)?.seconds ?? 0;
      const bt = (b.updatedAt as { seconds?: number } | undefined)?.seconds ?? 0;
      return bt - at;
    });
  }, [buyerConvs, sellerConvs]);

  const unreadMessages = useMemo(() => {
    if (!user) return 0;
    return conversations.filter((c) => c.unreadFor === user.uid).length;
  }, [conversations, user]);

  const handleSignIn = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Signed in to QuadMarket.');
    } catch {
      showToast('Sign-in was canceled or blocked by the browser.');
    }
  }, [showToast]);

  const handleSignOut = useCallback(async () => {
    await signOut(auth);
    setView('home');
    showToast('Signed out.');
  }, [showToast]);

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
      ...prev.slice(-4),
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
    }, 520);
  }, []);

  const handleAddToCart = useCallback(
    (item: CatalogItem, explicitVariant?: string, originEl?: HTMLElement | null) => {
      if (item.status === 'sold') return;
      const variant = (explicitVariant ?? item.variants?.[0] ?? '').slice(
        0,
        BLUEPRINT_LIMITS.maxVariant
      );
      const entryId = `${sanitizeIdSegment(item.id)}_${sanitizeIdSegment(variant || 'std')}`.slice(
        0,
        120
      );

      setCartItems((prev) => {
        const existing = prev.find((p) => p.id === entryId);
        let next: CartEntry[];
        let updated: CartEntry;

        if (existing) {
          const nextQty =
            item.source === 'resale'
              ? 1
              : Math.min(BLUEPRINT_LIMITS.maxQuantity, existing.quantity + 1);
          updated = { ...existing, quantity: nextQty };
          next = prev.map((p) => (p.id === entryId ? updated : p));
        } else {
          updated = {
            id: entryId,
            productId: item.id,
            source: item.source,
            title: item.title.slice(0, BLUEPRINT_LIMITS.maxTitle),
            category: item.category,
            price: item.price,
            quantity: 1,
            variant,
            imageKey: item.imageKey,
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
      showToast(`Added ${item.title} to your bag.`);
    },
    [launchFlyAnimation, persistCartItem, showToast, user]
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
        const capped = Math.min(
          target.source === 'resale' ? 1 : BLUEPRINT_LIMITS.maxQuantity,
          nextQty
        );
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

  const handleMessageSeller = useCallback(
    async (item: CatalogItem) => {
      if (!user) {
        await handleSignIn();
        return;
      }
      if (item.source !== 'resale') return;
      if (item.sellerId === user.uid) {
        showToast('This is your own listing.');
        return;
      }

      const convId = buildConversationId(user.uid, item.sellerId, item.id);
      const convRef = doc(db, 'conversations', convId);

      try {
        const existing = await getDoc(convRef);
        if (!existing.exists()) {
          const buyerName = (
            profile?.displayName ||
            user.displayName ||
            user.email?.split('@')[0] ||
            'Student'
          ).slice(0, BLUEPRINT_LIMITS.maxDisplayName);

          await setDoc(convRef, {
            id: convId,
            listingId: item.id,
            listingTitle: item.title.slice(0, BLUEPRINT_LIMITS.maxTitle),
            listingPrice: item.price,
            listingImageKey: item.imageKey,
            buyerId: user.uid,
            buyerName,
            sellerId: item.sellerId,
            sellerName: item.sellerName.slice(0, BLUEPRINT_LIMITS.maxDisplayName),
            lastMessageText: '',
            lastMessageSenderId: '',
            lastOfferAmount: 0,
            unreadFor: '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        setActiveConversationId(convId);
        setView('messages');
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.WRITE, `conversations/${convId}`);
        } catch (wrapped) {
          showToast(parseFirestoreUserMessage(wrapped));
        }
      }
    },
    [handleSignIn, profile, showToast, user]
  );

  const handleUpdateListingStatus = useCallback(
    async (listingId: string, status: ListingStatus) => {
      const target = listings.find((l) => l.id === listingId);
      if (!target || target.status === 'sold') return;
      try {
        await updateDoc(doc(db, 'listings', listingId), {
          status,
          updatedAt: serverTimestamp(),
        });
        await loadListings();
        if (selectedProduct?.id === listingId) {
          setSelectedProduct((prev) => (prev ? { ...prev, status } : null));
        }
        showToast(`Listing marked as ${status}.`);
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.UPDATE, `listings/${listingId}`);
        } catch (wrapped) {
          showToast(parseFirestoreUserMessage(wrapped));
        }
      }
    },
    [listings, loadListings, selectedProduct?.id, showToast]
  );

  const handleDeleteListing = useCallback(
    async (listingId: string) => {
      try {
        await deleteDoc(doc(db, 'listings', listingId));
        await loadListings();
        if (selectedProduct?.id === listingId) {
          setSelectedProduct(null);
          setView('resale');
        }
        showToast('Listing removed.');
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

  const allCatalog = useMemo(() => {
    const resaleItems = listings.map(listingToCatalogItem);
    return [...resaleItems, ...STORE_CATALOG];
  }, [listings]);

  const myListings = useMemo(() => {
    if (!user) return [];
    return listings.filter((l) => l.sellerId === user.uid);
  }, [listings, user]);

  const filteredCatalog = useMemo(() => {
    const effectiveSource =
      view === 'shop' ? 'store' : view === 'resale' ? 'resale' : sourceFilter;

    const queryLower = searchQuery.trim().toLowerCase();
    const list = allCatalog.filter((item) => {
      if (effectiveSource !== 'all' && item.source !== effectiveSource) return false;
      if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
      if (onlySaved && !savedIds.includes(item.id)) return false;
      if (queryLower) {
        const hay = `${item.title} ${item.category} ${item.description} ${item.sellerName} ${item.campusLocation}`.toLowerCase();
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
  }, [allCatalog, onlySaved, savedIds, searchQuery, selectedCategory, sortBy, sourceFilter, view]);

  const cartCount = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems]
  );

  const handleNavigate = (next: AppView) => {
    setView(next);
    if (next === 'shop') setSourceFilter('store');
    if (next === 'resale') setSourceFilter('resale');
    if (next === 'home') setSourceFilter('all');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectCategory = (category: CategoryId) => {
    setSelectedCategory(category);
    setOnlySaved(false);
    setView('shop');
    setSourceFilter('all');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenProduct = (item: CatalogItem) => {
    setSelectedProduct(item);
    setView('product');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const scrollToCatalog = () => {
    catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const showCatalogPage = view === 'home' || view === 'shop' || view === 'resale';

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-clip bg-[#F3F3EF] text-[#14181F]">
      {/* Animated drifting background texture & interactive sheen */}
      <AmbientBackdrop />

      <div className="relative z-10 flex min-h-screen flex-col">
        <Header
          currentView={view}
          onNavigate={handleNavigate}
          cartCount={cartCount}
          onOpenCart={() => setCartOpen(true)}
          unreadMessages={unreadMessages}
          bagBumpKey={bagBumpKey}
          bagBtnRef={bagBtnRef}
        />

        <main className="flex-1">
          {view === 'home' && (
            <section className="mx-auto max-w-7xl px-6 pt-10 pb-12 lg:px-8 lg:pt-14">
              <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
                <div className="animate-rise flex flex-col justify-center lg:col-span-5">
                  <p className="text-xs font-medium text-[#555E68]">
                    Campus Store · Student Exchange
                  </p>
                  <h1 className="mt-3 font-display text-[clamp(2.25rem,4vw,3.6rem)] font-bold leading-[1.06] tracking-tight text-[#14181F] [text-wrap:balance]">
                    Everything for the semester, new or passed down.
                  </h1>
                  <p className="mt-5 max-w-md text-[15px] leading-relaxed text-[#555E68]">
                    Shop campus clothing, electronics, and drafting stationery, or buy and sell textbooks and used bicycles directly with fellow students.
                  </p>

                  <div className="mt-8 flex flex-wrap items-center gap-4">
                    <RippleButton
                      onClick={scrollToCatalog}
                      className="btn-kinetic rounded-lg bg-[#1B3B5F] px-6 py-3 text-sm font-medium text-white shadow-[0_10px_24px_-10px_rgba(27,59,95,0.5)] hover:bg-[#132C47]"
                    >
                      Browse Catalog
                    </RippleButton>
                    <button
                      type="button"
                      onClick={() => handleNavigate('sell')}
                      className="btn-ghost-kinetic rounded-lg border border-transparent px-3 py-2.5 text-sm font-semibold text-[#14181F] underline decoration-[#C8C8BE] underline-offset-4 hover:border-[#DFDFD7] hover:bg-[#FFFFFF]/80 hover:decoration-[#1B3B5F]"
                    >
                      List an Item
                    </button>
                  </div>

                  <dl className="mt-10 grid grid-cols-3 gap-4 border-t border-[#DFDFD7] pt-6">
                    <div>
                      <dt className="text-xs text-[#767F89]">Categories</dt>
                      <dd className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#14181F]">
                        6
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[#767F89]">Campus Pickup</dt>
                      <dd className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#14181F]">
                        $0
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[#767F89]">Student Listings</dt>
                      <dd className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#14181F]">
                        {listings.filter((l) => l.status === 'available').length}
                      </dd>
                    </div>
                  </dl>
                </div>

                {/* Interactive 3D Hero Stage with moving parallax object & offset depth plate */}
                <div className="animate-rise lg:col-span-7" style={{ animationDelay: '90ms' }}>
                  <div className="relative h-full animate-float-gentle">
                    <div
                      aria-hidden="true"
                      className="absolute inset-3 -right-2 -bottom-3 rounded-2xl bg-gradient-to-br from-[#1B3B5F]/18 to-[#14181F]/10 blur-[2px]"
                    />
                    <TiltStage
                      maxTilt={5.5}
                      glare={true}
                      className="hero-stage-shell relative h-full w-full overflow-hidden border border-[#DFDFD7] bg-[#ECECE8]"
                    >
                      <div className="aspect-[4/3] h-full w-full overflow-hidden lg:aspect-auto lg:min-h-[430px]">
                        <div
                          className="h-full w-full transition-transform duration-150 ease-out"
                          style={{
                            transform:
                              'translate3d(var(--obj-x, 0px), var(--obj-y, 0px), 0) scale(var(--obj-scale, 1))',
                            willChange: 'transform',
                          }}
                        >
                          <ProductMedia
                            imageKey="hero_campus"
                            alt="Curated college essentials including a navy hoodie, laptop, hardcover textbook, notebook, and coffee mug"
                            className="h-full w-full"
                          />
                        </div>
                      </div>
                    </TiltStage>
                  </div>
                </div>
              </div>
            </section>
          )}

          {showCatalogPage && (
            <section
              ref={catalogSectionRef}
              className="mx-auto max-w-7xl px-6 py-10 lg:px-8"
            >
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h2 className="font-display text-2xl font-bold tracking-tight text-[#14181F] sm:text-3xl">
                    {view === 'shop'
                      ? 'Campus Store'
                      : view === 'resale'
                      ? 'Student Resale'
                      : 'Featured Catalog'}
                  </h2>
                  <p className="mt-1 text-sm text-[#555E68]">
                    {view === 'resale'
                      ? 'Pre-owned books, stationery, electronics, and bicycles listed directly by students.'
                      : 'Hover cards to tilt and inspect items, save favorites, or add straight to your bag.'}
                  </p>
                </div>

                {view === 'home' && (
                  <div className="inline-flex items-center gap-1 rounded-lg border border-[#DFDFD7] bg-[#FFFFFF]/85 p-1 shadow-[0_4px_14px_-8px_rgba(20,24,31,0.16)] backdrop-blur-sm">
                    {(
                      [
                        { id: 'all', label: 'All Items' },
                        { id: 'store', label: 'Campus Store' },
                        { id: 'resale', label: 'Student Resale' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSourceFilter(opt.id)}
                        className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-all duration-150 active:scale-[0.96] ${
                          sourceFilter === opt.id
                            ? 'bg-[#1B3B5F] text-white shadow-sm'
                            : 'text-[#555E68] hover:text-[#14181F]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Filter & Search Toolbar */}
              <div className="mt-6 flex flex-col gap-4 rounded-xl border border-[#DFDFD7] bg-[#FFFFFF]/85 px-4 py-3.5 shadow-[0_8px_24px_-14px_rgba(20,24,31,0.15)] backdrop-blur-sm lg:flex-row lg:items-center lg:justify-between">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategory('all');
                      setOnlySaved(false);
                    }}
                    className={`btn-ghost-kinetic shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium ${
                      selectedCategory === 'all' && !onlySaved
                        ? 'bg-[#1B3B5F] text-white shadow-sm'
                        : 'text-[#555E68] hover:bg-[#ECECE8] hover:text-[#14181F]'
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
                        setOnlySaved(false);
                      }}
                      className={`btn-ghost-kinetic shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium ${
                        selectedCategory === cat.id && !onlySaved
                          ? 'bg-[#1B3B5F] text-white shadow-sm'
                          : 'text-[#555E68] hover:bg-[#ECECE8] hover:text-[#14181F]'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setOnlySaved((prev) => !prev)}
                    className={`btn-ghost-kinetic inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-3 py-1.5 text-xs font-medium ${
                      onlySaved
                        ? 'border-[#991B1B]/30 bg-[#991B1B]/10 text-[#991B1B]'
                        : 'border-transparent text-[#555E68] hover:bg-[#ECECE8] hover:text-[#14181F]'
                    }`}
                  >
                    <Heart className={`h-3.5 w-3.5 ${onlySaved ? 'fill-current' : ''}`} />
                    <span className="tabular-nums">Saved ({savedIds.length})</span>
                  </button>
                </div>

                <div className="flex items-center gap-3">
                  <div className="relative flex-1 sm:w-60 sm:flex-none">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#767F89]" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search items..."
                      aria-label="Search catalog"
                      className="w-full rounded-md border border-[#DFDFD7] bg-[#FFFFFF] py-2 pl-9 pr-3 text-sm text-[#14181F] transition-shadow focus:shadow-[0_0_0_3px_rgba(27,59,95,0.12)]"
                    />
                  </div>
                  <select
                    aria-label="Sort products"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as 'featured' | 'price-asc' | 'price-desc')}
                    className="rounded-md border border-[#DFDFD7] bg-[#FFFFFF] px-3 py-2 text-xs font-medium text-[#14181F] transition-shadow hover:border-[#1B3B5F]"
                  >
                    <option value="featured">Featured</option>
                    <option value="price-asc">Price: Low to High</option>
                    <option value="price-desc">Price: High to Low</option>
                  </select>
                </div>
              </div>

              {/* Product Grid with layered shadows & 3D tilt */}
              {filteredCatalog.length > 0 ? (
                <div className="mt-9 grid grid-cols-1 gap-x-7 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredCatalog.map((item, idx) => (
                    <ProductCard
                      key={`${item.source}-${item.id}`}
                      item={item}
                      index={idx}
                      isSaved={savedIds.includes(item.id)}
                      onToggleSave={handleToggleSave}
                      onQuickView={(selected) => setQuickViewItem(selected)}
                      isOwnListing={Boolean(user && item.source === 'resale' && item.sellerId === user.uid)}
                      onSelect={handleOpenProduct}
                      onAddToCart={(selected, originEl) => handleAddToCart(selected, undefined, originEl)}
                      onMessageSeller={(selected) => void handleMessageSeller(selected)}
                    />
                  ))}
                </div>
              ) : (
                <div className="mt-9 rounded-2xl border border-[#DFDFD7] bg-[#FFFFFF] px-8 py-14 text-center shadow-[0_14px_34px_-16px_rgba(20,24,31,0.12)]">
                  <p className="font-display text-lg font-semibold text-[#14181F]">
                    {onlySaved
                      ? 'No saved items yet'
                      : view === 'resale' && !listingsLoading && listings.length === 0
                      ? 'No student resale listings yet'
                      : 'No matching items found'}
                  </p>
                  <p className="mx-auto mt-2 max-w-md text-sm text-[#555E68]">
                    {onlySaved
                      ? 'Click the heart icon on any product listing to bookmark it here for later.'
                      : view === 'resale' && listings.length === 0
                      ? 'Be the first on campus to post used textbooks, stationery kits, or a commuter bicycle.'
                      : 'Try clearing your search or choosing a different category.'}
                  </p>
                  <div className="mt-6 flex flex-wrap justify-center gap-3">
                    {!onlySaved && (
                      <RippleButton
                        onClick={() => handleNavigate('sell')}
                        className="btn-kinetic rounded-lg bg-[#1B3B5F] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#132C47]"
                      >
                        List an Item
                      </RippleButton>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setSelectedCategory('all');
                        setOnlySaved(false);
                      }}
                      className="btn-ghost-kinetic rounded-lg border border-[#DFDFD7] bg-[#FFFFFF] px-5 py-2.5 text-sm font-medium text-[#14181F] hover:border-[#1B3B5F]"
                    >
                      Show All Items
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}

          {view === 'home' && (
            <section className="mx-auto mt-12 max-w-7xl px-6 lg:px-8">
              <div className="grid grid-cols-1 gap-7 md:grid-cols-3">
                {[
                  {
                    icon: ShoppingBag,
                    title: '01. Unified Shopping Bag',
                    copy: 'Combine official campus store essentials with student resale finds in one cart, synced to your account with promo codes and pickup scheduling.',
                  },
                  {
                    icon: MessageSquare,
                    title: '02. Peer-to-Peer Messaging',
                    copy: 'Chat live with sellers about textbook editions, bicycle fit, or stationery bundles. Send offers and suggest safe public campus meetup spots.',
                  },
                  {
                    icon: ShieldCheck,
                    title: '03. Verified Checkout Gateway',
                    copy: 'Server-side payment sessions verify totals and issue signed receipts via card, UPI, or cash on campus pickup with full order history.',
                  },
                ].map((card) => {
                  const Icon = card.icon;
                  return (
                    <div
                      key={card.title}
                      className="product-card-shell p-6"
                    >
                      <Icon className="h-5 w-5 text-[#1B3B5F]" />
                      <h3 className="mt-3 font-display text-lg font-semibold text-[#14181F]">
                        {card.title}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-[#555E68]">
                        {card.copy}
                      </p>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {view === 'product' && selectedProduct && (
            <ProductDetailView
              item={selectedProduct}
              isOwnListing={Boolean(
                user && selectedProduct.source === 'resale' && selectedProduct.sellerId === user.uid
              )}
              onBack={() => setView(selectedProduct.source === 'resale' ? 'resale' : 'shop')}
              onAddToCart={handleAddToCart}
              onMessageSeller={(item) => void handleMessageSeller(item)}
              onUpdateStatus={handleUpdateListingStatus}
              onDeleteListing={handleDeleteListing}
            />
          )}

          {view === 'sell' && (
            <div className="animate-rise">
              <SellListingView
                user={user}
                onSignIn={handleSignIn}
                onCreated={async () => {
                  await loadListings();
                  showToast('Your listing is live in Student Resale.');
                  setView('resale');
                  setSourceFilter('resale');
                }}
              />
            </div>
          )}

          {view === 'messages' && (
            <div className="animate-rise">
              <MessagesView
                user={user}
                conversations={conversations}
                activeConversationId={activeConversationId}
                onSelectConversation={setActiveConversationId}
                onSignIn={handleSignIn}
                onBrowseResale={() => handleNavigate('resale')}
              />
            </div>
          )}

          {view === 'account' && (
            <div className="animate-rise">
              <AccountView
                user={user}
                profile={profile}
                myListings={myListings}
                onSignIn={handleSignIn}
                onSignOut={handleSignOut}
                onProfileSaved={(next) => setProfile(next)}
                onUpdateListingStatus={handleUpdateListingStatus}
                onDeleteListing={handleDeleteListing}
                onGoSell={() => handleNavigate('sell')}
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
        profile={profile}
        onSignIn={handleSignIn}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveCartItem}
        onClearCart={handleClearCart}
        onViewOrders={() => handleNavigate('account')}
      />

      <QuickViewModal
        item={quickViewItem}
        isSaved={Boolean(quickViewItem && savedIds.includes(quickViewItem.id))}
        isOwnListing={Boolean(
          user && quickViewItem?.source === 'resale' && quickViewItem.sellerId === user.uid
        )}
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
          className="animate-toast-up fixed bottom-6 left-1/2 z-50 rounded-lg bg-[#14181F] px-4 py-2.5 text-sm font-medium text-white shadow-[0_14px_34px_-10px_rgba(20,24,31,0.45)]"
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
    </ErrorBoundary>
  );
}
