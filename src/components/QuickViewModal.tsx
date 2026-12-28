
import { useEffect } from 'react';
import { Eye, Heart, Lock, MapPin, MessageSquare, ShieldCheck, X } from 'lucide-react';
import { ProductMedia } from './ProductMedia';
import { RippleButton, TiltStage } from './MotionPrimitives';
import { DETAIL_LABELS } from '../data/categoryQuestions';
import type { ListingDetailKey } from '../data/categoryQuestions';
import { CATEGORY_LABELS, formatPrice } from '../types/marketplace';
import type { CatalogItem } from '../types/marketplace';

interface QuickViewModalProps {
  item: CatalogItem | null;
  isSaved: boolean;
  isOwnListing: boolean;
  onClose: () => void;
  onToggleSave: (itemId: string) => void;
  onAddToCart: (item: CatalogItem, variant: string, originEl?: HTMLElement | null) => void;
  onOpenFullPage: (item: CatalogItem) => void;
  onMessageSeller: (item: CatalogItem) => void;
}

export function QuickViewModal({
  item,
  isSaved,
  isOwnListing,
  onClose,
  onToggleSave,
  onAddToCart,
  onOpenFullPage,
  onMessageSeller,
}: QuickViewModalProps) {
  useEffect(() => {
    if (!item) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [item, onClose]);

  if (!item) return null;

  const isSold = item.status === 'sold';
  const showDiscount = item.originalPrice > item.price;

  const detailEntries = Object.entries(item.details || {})
    .filter(([, value]) => typeof value === 'string' && value.trim().length > 0)
    .slice(0, 6)
    .map(([key, value]) => ({
      key,
      label: DETAIL_LABELS[key as ListingDetailKey] || key,
      value: value as string,
    }));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B241E]/45 p-4 backdrop-blur-[3px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Quick look for ${item.title}`}
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-in relative grid max-h-[90vh] w-full max-w-4xl grid-cols-1 overflow-y-auto rounded-[22px] border border-[#DDD3C4] bg-[#FCF9F4] shadow-[0_28px_70px_-20px_rgba(43,36,30,0.35)] md:grid-cols-12"
      >
        <button
          type="button"
          aria-label="Close quick look"
          onClick={onClose}
          className="btn-ghost-kinetic absolute top-4 right-4 z-20 inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#DDD3C4] bg-[#FCF9F4] text-[#2B241E]"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center bg-[#ECE4D7] p-6 md:col-span-6">
          <TiltStage
            maxTilt={3.2}
            className="w-full overflow-hidden rounded-[14px] border border-[#DDD3C4] bg-[#FCF9F4] p-2 shadow-[0_14px_30px_-14px_rgba(43,36,30,0.22)]"
          >
            <div className="aspect-[4/3] w-full overflow-hidden rounded-[10px]">
              <div
                className="h-full w-full transition-transform duration-150 ease-out"
                style={{
                  transform:
                    'translate3d(var(--obj-x, 0px), var(--obj-y, 0px), 0) scale(var(--obj-scale, 1))',
                }}
              >
                <ProductMedia
                  imageKey={item.imageKey}
                  imageUrl={item.imageUrls?.[0]}
                  alt={item.title}
                  className="h-full w-full"
                />
              </div>
            </div>
          </TiltStage>
        </div>

        <div className="flex flex-col p-6 md:col-span-6 md:p-8">
          <div className="flex items-center gap-1.5 text-xs text-[#65594E]">
            <span>{CATEGORY_LABELS[item.category]}</span>
            <span aria-hidden="true">·</span>
            <span>{item.condition}</span>
            <span aria-hidden="true">·</span>
            <span className={isSold ? 'font-semibold text-[#8E352E]' : 'font-semibold text-[#2B5B3F]'}>
              {isSold ? 'Sold' : item.status === 'reserved' ? 'Reserved' : 'Available'}
            </span>
          </div>

          <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight text-[#2B241E]">
            {item.title}
          </h2>

          <div className="mt-3 flex items-baseline gap-2.5">
            <span className="font-mono text-2xl font-semibold tabular-nums text-[#2B241E]">
              {formatPrice(item.price)}
            </span>
            {showDiscount && (
              <span className="font-mono text-sm tabular-nums text-[#86786A] line-through">
                {formatPrice(item.originalPrice)}
              </span>
            )}
          </div>

          <p className="mt-3 text-sm leading-relaxed text-[#65594E]">{item.description}</p>

          {detailEntries.length > 0 && (
            <dl className="mt-4 grid grid-cols-2 gap-2.5 border-t border-[#ECE4D7] pt-3.5 text-xs">
              {detailEntries.map((entry) => (
                <div key={entry.key}>
                  <dt className="text-[#86786A]">{entry.label}</dt>
                  <dd className="font-medium text-[#2B241E]">{entry.value}</dd>
                </div>
              ))}
            </dl>
          )}

          <div className="mt-4 space-y-1.5 border-t border-[#ECE4D7] pt-3.5 text-xs text-[#65594E]">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-3.5 w-3.5 text-[#2F4A3A]" />
              <span>Listed by {item.sellerName}</span>
            </div>
            <div className="flex items-center gap-2">
              <MapPin className="h-3.5 w-3.5 text-[#8C6A43]" />
              <span>Pickup: {item.campusLocation}</span>
            </div>
            <div className="flex items-center gap-2 text-[#86786A]">
              <Lock className="h-3 w-3" />
              <span>Contact numbers stay private.</span>
            </div>
          </div>

          <div className="mt-auto flex flex-col gap-2.5 pt-5">
            <div className="flex gap-2">
              <RippleButton
                disabled={isSold || isOwnListing}
                onClick={(e) => {
                  onAddToCart(item, '', e.currentTarget);
                }}
                className="btn-kinetic flex-1 rounded-xl bg-[#2F4A3A] px-5 py-2.5 text-sm font-semibold text-[#FCF9F4] disabled:cursor-not-allowed disabled:bg-[#D9CFC0] disabled:text-[#65594E]"
              >
                {isSold ? 'Sold' : isOwnListing ? 'Your listing' : `Add to bag · ${formatPrice(item.price)}`}
              </RippleButton>
              <button
                type="button"
                aria-label={isSaved ? 'Remove from wishlist' : 'Save to wishlist'}
                onClick={() => onToggleSave(item.id)}
                className={`btn-ghost-kinetic inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl border ${
                  isSaved
                    ? 'border-[#8E352E]/30 bg-[#8E352E]/5 text-[#8E352E]'
                    : 'border-[#DDD3C4] bg-[#FCF9F4] text-[#65594E]'
                }`}
              >
                <Heart className={`h-4 w-4 ${isSaved ? 'fill-current animate-heart-pop' : ''}`} />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenFullPage(item);
                }}
                className="btn-ghost-kinetic inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#DDD3C4] bg-[#FCF9F4] px-4 py-2 text-xs font-medium text-[#2B241E]"
              >
                <Eye className="h-3.5 w-3.5" />
                See full details
              </button>
              {!isOwnListing && !isSold && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onMessageSeller(item);
                  }}
                  className="btn-ghost-kinetic inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#2F4A3A]/40 bg-[#FCF9F4] px-4 py-2 text-xs font-medium text-[#2F4A3A] hover:bg-[#E9EFEA]"
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  Contact seller
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
