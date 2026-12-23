import { useEffect, useState } from 'react';
import { Eye, Heart, MapPin, MessageSquare, ShieldCheck, X } from 'lucide-react';
import { ProductMedia } from './ProductMedia';
import { RippleButton, TiltStage } from './MotionPrimitives';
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
  const [selectedVariant, setSelectedVariant] = useState(item?.variants?.[0] ?? '');

  useEffect(() => {
    setSelectedVariant(item?.variants?.[0] ?? '');
  }, [item?.id, item?.variants]);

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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#14181F]/45 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Quick view for ${item.title}`}
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-in relative grid w-full max-w-4xl grid-cols-1 overflow-hidden rounded-2xl border border-[#DFDFD7] bg-[#FFFFFF] shadow-[0_32px_80px_-20px_rgba(20,24,31,0.35)] md:grid-cols-12"
      >
        <button
          type="button"
          aria-label="Close quick view"
          onClick={onClose}
          className="btn-ghost-kinetic absolute top-4 right-4 z-20 inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#E2E2DC] bg-[#FFFFFF]/90 text-[#14181F]"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="bg-[#ECECE8] p-6 md:col-span-6 flex items-center">
          <TiltStage
            maxTilt={7}
            className="w-full overflow-hidden rounded-xl border border-[#DFDFD7] shadow-[0_18px_38px_-14px_rgba(20,24,31,0.22)]"
          >
            <div className="aspect-[4/3] w-full overflow-hidden">
              <div
                className="h-full w-full transition-transform duration-150 ease-out"
                style={{
                  transform:
                    'translate3d(var(--obj-x, 0px), var(--obj-y, 0px), 0) scale(var(--obj-scale, 1))',
                }}
              >
                <ProductMedia imageKey={item.imageKey} alt={item.title} className="h-full w-full" />
              </div>
            </div>
          </TiltStage>
        </div>

        <div className="flex flex-col p-6 md:col-span-6 md:p-8">
          <div className="flex items-center gap-1.5 text-xs text-[#555E68]">
            <span>{CATEGORY_LABELS[item.category]}</span>
            <span aria-hidden="true">·</span>
            <span>{item.condition}</span>
            <span aria-hidden="true">·</span>
            <span>{item.source === 'store' ? 'Campus Store' : 'Student Resale'}</span>
          </div>

          <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-[#14181F]">
            {item.title}
          </h2>

          <div className="mt-3 flex items-baseline gap-2.5">
            <span className="font-mono text-2xl font-semibold tabular-nums text-[#14181F]">
              {formatPrice(item.price)}
            </span>
            {showDiscount && (
              <span className="font-mono text-sm tabular-nums text-[#767F89] line-through">
                {formatPrice(item.originalPrice)}
              </span>
            )}
          </div>

          <p className="mt-4 text-sm leading-relaxed text-[#555E68]">{item.description}</p>

          {item.variants && item.variants.length > 0 && (
            <div className="mt-5">
              <p className="text-xs font-medium text-[#14181F]">Option</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {item.variants.map((variant) => {
                  const active = selectedVariant === variant;
                  return (
                    <button
                      key={variant}
                      type="button"
                      onClick={() => setSelectedVariant(variant)}
                      className={`btn-ghost-kinetic rounded-md border px-3 py-1.5 text-xs font-medium ${
                        active
                          ? 'border-[#1B3B5F] bg-[#1B3B5F] text-white'
                          : 'border-[#E2E2DC] bg-[#FFFFFF] text-[#14181F]'
                      }`}
                    >
                      {variant}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="mt-5 space-y-2 border-t border-[#ECECE8] pt-4 text-xs text-[#555E68]">
            <div className="flex items-center gap-2">
              <MapPin className="h-3.5 w-3.5 text-[#1B3B5F]" />
              <span>Pickup spot: {item.campusLocation}</span>
            </div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-3.5 w-3.5 text-[#1B3B5F]" />
              <span>
                {item.source === 'store'
                  ? 'QuadMarket Store · Verified checkout'
                  : `Listed by ${item.sellerName}`}
              </span>
            </div>
          </div>

          <div className="mt-auto flex flex-col gap-2.5 pt-6">
            <div className="flex gap-2">
              <RippleButton
                disabled={isSold || isOwnListing}
                onClick={(e) => {
                  onAddToCart(item, selectedVariant, e.currentTarget);
                }}
                className="btn-kinetic flex-1 rounded-lg bg-[#1B3B5F] px-5 py-2.5 text-sm font-medium text-white disabled:cursor-not-allowed disabled:bg-[#CFCDC5] disabled:text-[#555E68]"
              >
                {isSold ? 'Sold' : isOwnListing ? 'Your Listing' : `Add to Bag · ${formatPrice(item.price)}`}
              </RippleButton>
              <button
                type="button"
                aria-label={isSaved ? 'Remove from saved' : 'Save item'}
                onClick={() => onToggleSave(item.id)}
                className={`btn-ghost-kinetic inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-lg border ${
                  isSaved
                    ? 'border-[#991B1B]/40 bg-[#991B1B]/5 text-[#991B1B]'
                    : 'border-[#E2E2DC] bg-[#FFFFFF] text-[#555E68]'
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
                className="btn-ghost-kinetic inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#E2E2DC] bg-[#FFFFFF] px-4 py-2 text-xs font-medium text-[#14181F]"
              >
                <Eye className="h-3.5 w-3.5" />
                Full Details
              </button>
              {item.source === 'resale' && !isOwnListing && !isSold && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onMessageSeller(item);
                  }}
                  className="btn-ghost-kinetic inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#E2E2DC] bg-[#FFFFFF] px-4 py-2 text-xs font-medium text-[#14181F]"
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  Message Seller
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
