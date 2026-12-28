
import { useEffect, useState } from 'react';
import { ArrowLeft, Heart, Lock, MapPin, MessageSquare, ShieldCheck, Trash2 } from 'lucide-react';
import { ProductMedia } from './ProductMedia';
import { RippleButton, TiltStage } from './MotionPrimitives';
import { DETAIL_LABELS } from '../data/categoryQuestions';
import type { ListingDetailKey } from '../data/categoryQuestions';
import { CATEGORY_LABELS, formatPrice } from '../types/marketplace';
import type { CatalogItem, ListingStatus } from '../types/marketplace';

interface ProductDetailViewProps {
  item: CatalogItem;
  isOwnListing: boolean;
  isSaved: boolean;
  onToggleSave: (itemId: string) => void;
  onBack: () => void;
  onAddToCart: (item: CatalogItem, variant: string, originEl?: HTMLElement | null) => void;
  onMessageSeller: (item: CatalogItem) => void;
  onUpdateStatus?: (listingId: string, status: ListingStatus) => Promise<void>;
  onDeleteListing?: (listingId: string) => Promise<void>;
}

export function ProductDetailView({
  item,
  isOwnListing,
  isSaved,
  onToggleSave,
  onBack,
  onAddToCart,
  onMessageSeller,
  onUpdateStatus,
  onDeleteListing,
}: ProductDetailViewProps) {
  const [busy, setBusy] = useState(false);
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);

  useEffect(() => {
    setActivePhotoIndex(0);
  }, [item.id]);

  const photos = item.imageUrls && item.imageUrls.length > 0 ? item.imageUrls : [];
  const activePhotoUrl = photos[activePhotoIndex];
  const isSold = item.status === 'sold';
  const showDiscount = item.originalPrice > item.price;

  const detailEntries = Object.entries(item.details || {})
    .filter(([, value]) => typeof value === 'string' && value.trim().length > 0)
    .map(([key, value]) => ({
      key,
      label: DETAIL_LABELS[key as ListingDetailKey] || key,
      value: value as string,
    }));

  const handleToggleStatus = async (next: ListingStatus) => {
    if (!onUpdateStatus || busy) return;
    setBusy(true);
    try {
      await onUpdateStatus(item.id, next);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!onDeleteListing || busy) return;
    setBusy(true);
    try {
      await onDeleteListing(item.id);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="animate-view-switch mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
      <button
        type="button"
        onClick={onBack}
        className="btn-ghost-kinetic mb-6 inline-flex items-center gap-2 rounded-xl border border-[#DDD3C4] bg-[#FCF9F4] px-4 py-2 text-xs font-semibold text-[#2B241E] hover:border-[#2F4A3A] sm:mb-8 sm:text-sm"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Shop
      </button>

      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-12">
        {/* Left: Framed Gallery & Specification Sheet */}
        <div className="space-y-6 lg:col-span-7">
          <div className="relative">
            <div className="product-depth-backing" aria-hidden="true" />
            <TiltStage
              maxTilt={2.8}
              className="hero-stage-shell overflow-hidden border border-[#DDD3C4] bg-[#FCF9F4] p-3"
            >
              <div className="aspect-[4/3] w-full overflow-hidden rounded-[14px] bg-[#ECE4D7]">
                <div
                  key={activePhotoIndex}
                  className="animate-tab-panel h-full w-full transition-transform duration-150 ease-out"
                  style={{
                    transform:
                      'translate3d(var(--obj-x, 0px), var(--obj-y, 0px), 0) scale(var(--obj-scale, 1))',
                  }}
                >
                  <ProductMedia
                    imageKey={item.imageKey}
                    imageUrl={activePhotoUrl}
                    alt={item.title}
                    className="h-full w-full"
                  />
                </div>
              </div>
            </TiltStage>
          </div>

          {photos.length > 1 && (
            <div className="no-scrollbar flex items-center gap-3 overflow-x-auto pb-1">
              {photos.map((url, idx) => (
                <button
                  key={`${item.id}-thumb-${idx}`}
                  type="button"
                  onClick={() => setActivePhotoIndex(idx)}
                  aria-label={`View photo ${idx + 1}`}
                  className={`relative h-16 w-20 shrink-0 overflow-hidden rounded-xl border-2 transition-all duration-200 ${
                    idx === activePhotoIndex
                      ? 'scale-[1.02] border-[#2F4A3A] shadow-sm'
                      : 'border-[#DDD3C4] opacity-75 hover:opacity-100'
                  }`}
                >
                  <img src={url} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}

          {/* Condition Notes & Structured Spec Table */}
          <div className="editorial-card p-6 sm:p-8">
            <p className="text-xs font-semibold tracking-[0.12em] text-[#8C6A43] uppercase">
              Item Overview
            </p>
            <h2 className="mt-1.5 font-display text-xl font-semibold text-[#2B241E]">
              Condition notes
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed whitespace-pre-line text-[#65594E]">
              {item.description}
            </p>

            {detailEntries.length > 0 && (
              <div className="mt-7 border-t border-[#ECE4D7] pt-6">
                <h3 className="text-xs font-semibold tracking-[0.1em] text-[#86786A] uppercase">
                  {CATEGORY_LABELS[item.category]} specifications
                </h3>
                <dl className="mt-4 divide-y divide-[#ECE4D7] rounded-xl border border-[#ECE4D7] bg-[#F4EFE6]/70">
                  {detailEntries.map((entry) => (
                    <div
                      key={entry.key}
                      className="flex flex-col justify-between gap-1 px-4 py-3 sm:flex-row sm:items-center sm:gap-4"
                    >
                      <dt className="text-xs font-medium text-[#86786A]">{entry.label}</dt>
                      <dd className="text-sm font-medium text-[#2B241E] sm:text-right">
                        {entry.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
          </div>
        </div>

        {/* Right: Sticky Purchase & Meetup Card */}
        <div className="editorial-card p-6 sm:p-8 lg:sticky lg:top-24 lg:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#65594E]">
            <span>
              {CATEGORY_LABELS[item.category]} · {item.condition}
              {item.negotiable ? ' · Open to offers' : ''}
            </span>
            <span
              className={`font-semibold ${
                isSold
                  ? 'text-[#8E352E]'
                  : item.status === 'reserved'
                  ? 'text-[#8B5A1F]'
                  : 'text-[#2B5B3F]'
              }`}
            >
              {isSold ? 'Sold' : item.status === 'reserved' ? 'Reserved' : 'Available'}
            </span>
          </div>

          <div className="mt-3 flex items-start justify-between gap-3">
            <h1 className="font-display text-2xl font-semibold tracking-tight text-[#2B241E] sm:text-3xl [text-wrap:balance]">
              {item.title}
            </h1>
            <button
              type="button"
              aria-label={isSaved ? 'Remove from wishlist' : 'Save to wishlist'}
              onClick={() => onToggleSave(item.id)}
              className={`btn-ghost-kinetic inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border ${
                isSaved
                  ? 'border-[#8E352E]/25 bg-[#8E352E]/5 text-[#8E352E]'
                  : 'border-[#DDD3C4] bg-[#FCF9F4] text-[#65594E] hover:text-[#2B241E]'
              }`}
            >
              <Heart className={`h-4 w-4 ${isSaved ? 'fill-current animate-heart-pop' : ''}`} />
            </button>
          </div>

          <div className="mt-5 flex items-baseline gap-3 border-b border-[#ECE4D7] pb-5">
            <span className="font-mono text-3xl font-semibold tabular-nums text-[#2B241E]">
              {formatPrice(item.price)}
            </span>
            {showDiscount && (
              <span className="font-mono text-sm tabular-nums text-[#86786A] line-through">
                {formatPrice(item.originalPrice)}
              </span>
            )}
          </div>

          <div className="mt-5 space-y-3 text-sm text-[#65594E]">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#2F4A3A]" />
              <span>Listed by {item.sellerName}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <MapPin className="h-4 w-4 shrink-0 text-[#8C6A43]" />
              <span>Pickup spot: {item.campusLocation}</span>
            </div>
            <div className="flex items-start gap-2.5">
              <MessageSquare className="mt-0.5 h-4 w-4 shrink-0 text-[#2F4A3A]" />
              <span>Confirm timing and inspect in person before final handover.</span>
            </div>
            <div className="flex items-center gap-2.5 text-xs text-[#86786A]">
              <Lock className="h-3.5 w-3.5 shrink-0" />
              <span>Personal contact numbers stay private at all times.</span>
            </div>
          </div>

          <div className="mt-7 flex flex-col gap-3">
            {isOwnListing ? (
              <div className="rounded-xl border border-[#ECE4D7] bg-[#F4EFE6] p-4">
                <p className="text-xs font-semibold text-[#65594E]">Manage your listing</p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <RippleButton
                    disabled={busy}
                    onClick={() => handleToggleStatus(isSold ? 'available' : 'sold')}
                    className={`btn-kinetic rounded-xl px-4 py-2.5 text-xs font-semibold disabled:opacity-50 ${
                      isSold
                        ? 'bg-[#2F4A3A] text-white hover:bg-[#23382C]'
                        : 'bg-[#8E352E] text-white hover:bg-[#752B25]'
                    }`}
                  >
                    {isSold ? 'Mark as Available' : 'Mark as Sold'}
                  </RippleButton>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleDelete}
                    className="btn-ghost-kinetic ml-auto inline-flex items-center gap-1.5 rounded-xl border border-[#DDD3C4] bg-[#FCF9F4] px-3.5 py-2.5 text-xs font-medium text-[#8E352E] hover:border-[#8E352E] disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </div>
              </div>
            ) : (
              <>
                <RippleButton
                  disabled={isSold}
                  onClick={(e) => onAddToCart(item, '', e.currentTarget)}
                  className="btn-kinetic w-full rounded-xl bg-[#2F4A3A] px-5 py-3.5 text-sm font-semibold text-[#FCF9F4] hover:bg-[#23382C] disabled:cursor-not-allowed disabled:bg-[#D9CFC0] disabled:text-[#65594E]"
                >
                  {isSold ? 'Sold out' : `Add to bag · ${formatPrice(item.price)}`}
                </RippleButton>
                {!isSold && (
                  <button
                    type="button"
                    onClick={() => onMessageSeller(item)}
                    className="btn-ghost-kinetic inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#2F4A3A]/45 bg-[#FCF9F4] px-5 py-3 text-sm font-semibold text-[#2F4A3A] hover:border-[#2F4A3A] hover:bg-[#E9EFEA]"
                  >
                    <MessageSquare className="h-4 w-4" />
                    Contact seller
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
