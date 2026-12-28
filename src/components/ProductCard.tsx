
import { Eye, Heart, MapPin, MessageSquare } from 'lucide-react';
import { ProductMedia } from './ProductMedia';
import { RippleButton, TiltStage } from './MotionPrimitives';
import { CATEGORY_LABELS, formatPrice } from '../types/marketplace';
import type { CatalogItem } from '../types/marketplace';

interface ProductCardProps {
  item: CatalogItem;
  onSelect: (item: CatalogItem) => void;
  onQuickView?: (item: CatalogItem) => void;
  onAddToCart: (item: CatalogItem, originEl?: HTMLElement | null) => void;
  onMessageSeller?: (item: CatalogItem) => void;
  onToggleSave?: (itemId: string) => void;
  isSaved?: boolean;
  isOwnListing?: boolean;
  index?: number;
}

export function ProductCard({
  item,
  onSelect,
  onQuickView,
  onAddToCart,
  onMessageSeller,
  onToggleSave,
  isSaved = false,
  isOwnListing = false,
  index = 0,
}: ProductCardProps) {
  const isSold = item.status === 'sold';
  const showDiscount = item.originalPrice > item.price;
  const primaryPhoto = item.imageUrls?.[0];
  const photoCount = item.imageUrls?.length || 0;
  const savingsPercent =
    showDiscount && item.originalPrice > 0
      ? Math.round(((item.originalPrice - item.price) / item.originalPrice) * 100)
      : 0;

  return (
    <div
      className="product-card-wrapper animate-card-filter relative"
      style={{ animationDelay: `${Math.min(index, 6) * 35}ms` }}
    >
      <div className="product-depth-backing" aria-hidden="true" />

      <TiltStage maxTilt={3.0} className="product-card-shell group flex h-full flex-col overflow-hidden">
        {/* Framed Media Block */}
        <div className="p-2 pb-0 sm:p-3 sm:pb-0">
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[10px] border border-[#DDD3C4]/80 bg-[#ECE4D7] sm:rounded-[12px]">
            <button
              type="button"
              onClick={() => onSelect(item)}
              className="block h-full w-full text-left focus-visible:outline-2"
              aria-label={`View ${item.title}`}
            >
              <div
                className="h-full w-full transition-transform duration-200 ease-out"
                style={{
                  transform:
                    'translate3d(var(--obj-x, 0px), var(--obj-y, 0px), 0) scale(var(--obj-scale, 1))',
                }}
              >
                <ProductMedia
                  imageKey={item.imageKey}
                  imageUrl={primaryPhoto}
                  alt={item.title}
                  className="h-full w-full"
                />
              </div>
            </button>

            {photoCount > 1 && (
              <span className="pointer-events-none absolute right-2 bottom-2 rounded-md bg-[#2B241E]/80 px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#FCF9F4] backdrop-blur-sm tabular-nums sm:right-2.5 sm:bottom-2.5 sm:px-2 sm:text-[11px]">
                {photoCount} photos
              </span>
            )}

            {onToggleSave && (
              <button
                type="button"
                aria-label={isSaved ? `Remove ${item.title} from wishlist` : `Add ${item.title} to wishlist`}
                title={isSaved ? 'Remove from wishlist' : 'Save to wishlist'}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleSave(item.id);
                }}
                className={`btn-ghost-kinetic absolute top-2 right-2 z-10 inline-flex h-8 w-8 items-center justify-center rounded-full border sm:top-2.5 sm:right-2.5 sm:h-9 sm:w-9 ${
                  isSaved
                    ? 'border-[#8E352E]/30 bg-[#FCF9F4] text-[#8E352E]'
                    : 'border-[#DDD3C4] bg-[#FCF9F4]/92 text-[#65594E] hover:text-[#2B241E]'
                }`}
              >
                <Heart className={`h-3.5 w-3.5 sm:h-4 sm:w-4 ${isSaved ? 'fill-current animate-heart-pop' : ''}`} />
              </button>
            )}

            {onQuickView && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onQuickView(item);
                }}
                className="btn-ghost-kinetic absolute bottom-2.5 left-2.5 z-10 hidden translate-y-1 items-center gap-1.5 rounded-lg border border-[#DDD3C4] bg-[#FCF9F4]/95 px-2.5 py-1.5 text-xs font-medium text-[#2B241E] opacity-0 transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100 focus-visible:translate-y-0 focus-visible:opacity-100 sm:inline-flex"
              >
                <Eye className="h-3.5 w-3.5 text-[#2F4A3A]" />
                Quick look
              </button>
            )}
          </div>
        </div>

        {/* Structured Swiss-Editorial Body */}
        <div className="flex flex-1 flex-col px-3 pt-2.5 pb-3 sm:px-5 sm:pt-4 sm:pb-5">
          {/* Unboxed Metadata Row */}
          <div className="flex items-center justify-between gap-1.5 text-[11px] text-[#65594E] sm:gap-2 sm:text-xs">
            <span className="truncate">
              {CATEGORY_LABELS[item.category]} · {item.condition}
            </span>
            <span
              className={`shrink-0 font-medium ${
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

          {/* Primary Title */}
          <button
            type="button"
            onClick={() => onSelect(item)}
            className="mt-1.5 line-clamp-1 text-left font-display text-[15px] font-semibold leading-snug text-[#2B241E] transition-colors hover:text-[#2F4A3A] sm:mt-2 sm:text-[18px]"
          >
            {item.title}
          </button>

          {/* Seller & Meetup Spot */}
          <div className="mt-1 flex items-center gap-1 truncate text-[11px] text-[#86786A] sm:mt-1.5 sm:gap-1.5 sm:text-xs">
            <span className="truncate">{item.sellerName}</span>
            <span aria-hidden="true" className="hidden sm:inline">·</span>
            <span className="hidden items-center gap-1 truncate sm:inline-flex">
              <MapPin className="h-3 w-3 shrink-0 text-[#8C6A43]" />
              <span className="truncate">{item.campusLocation}</span>
            </span>
          </div>

          {/* Pricing + Action Footer */}
          <div className="mt-auto pt-3 sm:pt-4">
            <div className="flex items-baseline justify-between gap-1.5 border-t border-[#ECE4D7] pt-2.5 sm:gap-2 sm:pt-3.5">
              <div className="flex items-baseline gap-1.5 sm:gap-2">
                <span className="font-mono text-[15px] font-semibold tabular-nums text-[#2B241E] sm:text-[17px]">
                  {formatPrice(item.price)}
                </span>
                {showDiscount && (
                  <span className="font-mono text-[11px] tabular-nums text-[#86786A] line-through sm:text-xs">
                    {formatPrice(item.originalPrice)}
                  </span>
                )}
              </div>
              {savingsPercent >= 10 && !isSold ? (
                <span className="hidden font-mono text-[11px] font-medium text-[#2F4A3A] tabular-nums sm:inline">
                  {savingsPercent}% off MRP
                </span>
              ) : item.negotiable && !isSold ? (
                <span className="hidden text-[11px] text-[#86786A] sm:inline">Open to offers</span>
              ) : null}
            </div>

            <div className="mt-2.5 flex flex-col gap-1.5 sm:mt-3.5 sm:flex-row sm:items-center sm:gap-2">
              {!isOwnListing && onMessageSeller && !isSold && (
                <button
                  type="button"
                  onClick={() => onMessageSeller(item)}
                  className="btn-ghost-kinetic inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#DDD3C4] bg-[#FCF9F4] px-2.5 py-1.5 text-xs font-medium text-[#2B241E] hover:border-[#2F4A3A] hover:text-[#2F4A3A] sm:min-h-[40px] sm:rounded-xl sm:px-3 sm:py-2"
                >
                  <MessageSquare className="h-3.5 w-3.5 shrink-0" />
                  <span>Message</span>
                </button>
              )}

              <RippleButton
                disabled={isSold || isOwnListing}
                onClick={(e) => onAddToCart(item, e.currentTarget)}
                className="btn-kinetic min-h-[38px] flex-1 whitespace-nowrap rounded-lg bg-[#2F4A3A] px-3 py-1.5 text-xs font-semibold text-[#FCF9F4] hover:bg-[#23382C] disabled:cursor-not-allowed disabled:bg-[#D9CFC0] disabled:text-[#65594E] disabled:shadow-none sm:min-h-[40px] sm:rounded-xl sm:px-3.5 sm:py-2"
              >
                {isSold ? 'Sold' : isOwnListing ? 'Your listing' : 'Add to bag'}
              </RippleButton>
            </div>
          </div>
        </div>
      </TiltStage>
    </div>
  );
}
