import { Eye, Heart } from 'lucide-react';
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

  return (
    <div
      className="product-card-wrapper animate-rise relative"
      style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}
    >
      {/* Offset recessed depth shadow plane behind each product listing */}
      <div className="product-depth-backing" aria-hidden="true" />

      <TiltStage maxTilt={6.5} glare={true} className="product-card-shell group flex h-full flex-col overflow-hidden">
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#ECECE8]">
          <button
            type="button"
            onClick={() => onSelect(item)}
            className="block h-full w-full text-left focus-visible:outline-2"
            aria-label={`View ${item.title}`}
          >
            {/* Parallax inner object layer moves dynamically with pointer */}
            <div
              className="h-full w-full transition-transform duration-150 ease-out"
              style={{
                transform:
                  'translate3d(var(--obj-x, 0px), var(--obj-y, 0px), 0) scale(var(--obj-scale, 1))',
                willChange: 'transform',
              }}
            >
              <ProductMedia
                imageKey={item.imageKey}
                alt={item.title}
                className="h-full w-full"
              />
            </div>
          </button>

          {/* Subtle tactile Wishlist toggle */}
          {onToggleSave && (
            <button
              type="button"
              aria-label={isSaved ? `Remove ${item.title} from saved` : `Save ${item.title}`}
              onClick={(e) => {
                e.stopPropagation();
                onToggleSave(item.id);
              }}
              className={`btn-ghost-kinetic absolute top-3 right-3 z-10 inline-flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur-sm ${
                isSaved
                  ? 'border-[#991B1B]/30 bg-[#FFFFFF]/95 text-[#991B1B]'
                  : 'border-[#FFFFFF]/70 bg-[#FFFFFF]/80 text-[#555E68] hover:text-[#14181F]'
              }`}
            >
              <Heart className={`h-4 w-4 ${isSaved ? 'fill-current animate-heart-pop' : ''}`} />
            </button>
          )}

          {/* Hover Quick View trigger */}
          {onQuickView && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onQuickView(item);
              }}
              className="btn-ghost-kinetic absolute bottom-3 left-3 z-10 inline-flex items-center gap-1.5 rounded-md border border-[#FFFFFF]/70 bg-[#FFFFFF]/90 px-2.5 py-1.5 text-xs font-medium text-[#14181F] opacity-0 backdrop-blur-sm transition-all duration-200 translate-y-1.5 group-hover:translate-y-0 group-hover:opacity-100 focus-visible:opacity-100 focus-visible:translate-y-0"
            >
              <Eye className="h-3.5 w-3.5 text-[#1B3B5F]" />
              Quick View
            </button>
          )}
        </div>

        <div className="flex flex-1 flex-col px-4 pt-4 pb-5 bg-[#FFFFFF]">
          <div className="flex items-center gap-1.5 truncate text-xs text-[#555E68]">
            <span>{CATEGORY_LABELS[item.category]}</span>
            <span aria-hidden="true">·</span>
            <span>{item.condition}</span>
            <span aria-hidden="true">·</span>
            <span className={item.status === 'sold' ? 'font-medium text-[#991B1B]' : ''}>
              {isSold ? 'Sold' : item.source === 'store' ? 'Campus Store' : 'Student Resale'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onSelect(item)}
            className="mt-1.5 line-clamp-1 text-left font-display text-[16px] font-semibold leading-snug text-[#14181F] transition-colors hover:text-[#1B3B5F]"
          >
            {item.title}
          </button>

          <p className="mt-1 truncate text-xs text-[#767F89]">
            {item.source === 'store'
              ? item.campusLocation
              : `${item.sellerName} · ${item.campusLocation}`}
          </p>

          <div className="mt-auto flex items-center justify-between gap-3 pt-4">
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-[15px] font-semibold tabular-nums text-[#14181F]">
                {formatPrice(item.price)}
              </span>
              {showDiscount && (
                <span className="font-mono text-xs tabular-nums text-[#767F89] line-through">
                  {formatPrice(item.originalPrice)}
                </span>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {item.source === 'resale' && !isOwnListing && onMessageSeller && !isSold && (
                <button
                  type="button"
                  onClick={() => onMessageSeller(item)}
                  className="btn-ghost-kinetic whitespace-nowrap rounded-md border border-[#DFDFD7] bg-[#FFFFFF] px-2.5 py-1.5 text-xs font-medium text-[#14181F] hover:border-[#1B3B5F] hover:text-[#1B3B5F]"
                >
                  Message
                </button>
              )}
              <RippleButton
                disabled={isSold || isOwnListing}
                onClick={(e) => onAddToCart(item, e.currentTarget)}
                className="btn-kinetic whitespace-nowrap rounded-md bg-[#1B3B5F] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#132C47] disabled:cursor-not-allowed disabled:bg-[#CFCDC5] disabled:text-[#555E68] disabled:shadow-none"
              >
                {isSold ? 'Sold' : isOwnListing ? 'Your Listing' : 'Add to Bag'}
              </RippleButton>
            </div>
          </div>
        </div>
      </TiltStage>
    </div>
  );
}
