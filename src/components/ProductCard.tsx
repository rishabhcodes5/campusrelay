import { Eye, Heart, MessageSquare } from 'lucide-react';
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

  return (
    <div
      className="product-card-wrapper animate-card-filter relative"
      style={{ animationDelay: `${Math.min(index, 6) * 35}ms` }}
    >
      {/* Subtle offset paper sheet behind card for tactile depth */}
      <div className="product-depth-backing" aria-hidden="true" />

      <TiltStage maxTilt={3.2} className="product-card-shell group flex h-full flex-col overflow-hidden">
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#ECE4D7]">
          <button
            type="button"
            onClick={() => onSelect(item)}
            className="block h-full w-full text-left focus-visible:outline-2"
            aria-label={`View ${item.title}`}
          >
            <div
              className="h-full w-full transition-transform duration-150 ease-out"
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
            <span className="pointer-events-none absolute bottom-3 right-3 rounded bg-[#2B241E]/75 px-2 py-0.5 text-[11px] font-medium text-[#FCF9F4] backdrop-blur-sm">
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
              className={`btn-ghost-kinetic absolute top-3 right-3 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full border sm:h-9 sm:w-9 ${
                isSaved
                  ? 'border-[#8E352E]/25 bg-[#FCF9F4] text-[#8E352E]'
                  : 'border-[#DDD3C4] bg-[#FCF9F4]/92 text-[#65594E] hover:text-[#2B241E]'
              }`}
            >
              <Heart className={`h-4 w-4 ${isSaved ? 'fill-current animate-heart-pop' : ''}`} />
            </button>
          )}

          {onQuickView && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onQuickView(item);
              }}
              className="btn-ghost-kinetic absolute bottom-3 left-3 z-10 hidden items-center gap-1.5 rounded-md border border-[#DDD3C4] bg-[#FCF9F4]/95 px-2.5 py-1.5 text-xs font-medium text-[#2B241E] opacity-0 transition-all duration-200 translate-y-1 group-hover:translate-y-0 group-hover:opacity-100 focus-visible:opacity-100 focus-visible:translate-y-0 sm:inline-flex"
            >
              <Eye className="h-3.5 w-3.5 text-[#2F4A3A]" />
              Quick look
            </button>
          )}
        </div>

        <div className="flex flex-1 flex-col bg-[#FCF9F4] px-4 pt-4 pb-4 sm:pb-5">
          <div className="flex items-center gap-1.5 truncate text-xs text-[#65594E]">
            <span>{CATEGORY_LABELS[item.category]}</span>
            <span aria-hidden="true">·</span>
            <span>{item.condition}</span>
            <span aria-hidden="true">·</span>
            <span
              className={
                isSold
                  ? 'font-medium text-[#8E352E]'
                  : item.status === 'reserved'
                  ? 'font-medium text-[#8B5A1F]'
                  : 'font-medium text-[#2B5B3F]'
              }
            >
              {isSold ? 'Sold' : item.status === 'reserved' ? 'Reserved' : 'Available'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onSelect(item)}
            className="mt-1.5 line-clamp-1 text-left font-display text-[17px] font-semibold leading-snug text-[#2B241E] transition-colors hover:text-[#2F4A3A]"
          >
            {item.title}
          </button>

          <p className="mt-1 truncate text-xs text-[#86786A]">
            Listed by {item.sellerName}
          </p>

          <div className="mt-auto pt-4">
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-[16px] font-semibold tabular-nums text-[#2B241E]">
                {formatPrice(item.price)}
              </span>
              {showDiscount && (
                <span className="font-mono text-xs tabular-nums text-[#86786A] line-through">
                  {formatPrice(item.originalPrice)}
                </span>
              )}
              {item.negotiable && !isSold && (
                <span className="ml-auto text-[11px] text-[#86786A]">Open to offers</span>
              )}
            </div>

            <div className="mt-3 flex items-center gap-2">
              {!isOwnListing && onMessageSeller && !isSold && (
                <button
                  type="button"
                  onClick={() => onMessageSeller(item)}
                  className="btn-ghost-kinetic inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#DDD3C4] bg-[#FCF9F4] px-2.5 py-2 text-xs font-medium text-[#2B241E] hover:border-[#2F4A3A] hover:text-[#2F4A3A] sm:min-h-[38px]"
                >
                  <MessageSquare className="h-3.5 w-3.5 shrink-0" />
                  <span>Contact seller</span>
                </button>
              )}
              <RippleButton
                disabled={isSold || isOwnListing}
                onClick={(e) => onAddToCart(item, e.currentTarget)}
                className="btn-kinetic min-h-[44px] flex-1 whitespace-nowrap rounded-lg bg-[#2F4A3A] px-3 py-2 text-xs font-medium text-white hover:bg-[#23382C] disabled:cursor-not-allowed disabled:bg-[#D9CFC0] disabled:text-[#65594E] disabled:shadow-none sm:min-h-[38px]"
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
