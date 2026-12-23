import { useState } from 'react';
import { ArrowLeft, MapPin, MessageSquare, ShieldCheck, Trash2 } from 'lucide-react';
import { ProductMedia } from './ProductMedia';
import { RippleButton, TiltStage } from './MotionPrimitives';
import { CATEGORY_LABELS, formatPrice } from '../types/marketplace';
import type { CatalogItem, ListingStatus } from '../types/marketplace';

interface ProductDetailViewProps {
  item: CatalogItem;
  isOwnListing: boolean;
  onBack: () => void;
  onAddToCart: (item: CatalogItem, variant: string, originEl?: HTMLElement | null) => void;
  onMessageSeller: (item: CatalogItem) => void;
  onUpdateStatus?: (listingId: string, status: ListingStatus) => Promise<void>;
  onDeleteListing?: (listingId: string) => Promise<void>;
}

export function ProductDetailView({
  item,
  isOwnListing,
  onBack,
  onAddToCart,
  onMessageSeller,
  onUpdateStatus,
  onDeleteListing,
}: ProductDetailViewProps) {
  const [selectedVariant, setSelectedVariant] = useState(item.variants?.[0] ?? '');
  const [busy, setBusy] = useState(false);

  const isSold = item.status === 'sold';
  const showDiscount = item.originalPrice > item.price;

  const handleStatusChange = async (next: ListingStatus) => {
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
    <section className="animate-rise mx-auto max-w-7xl px-6 py-10 lg:px-8">
      <button
        type="button"
        onClick={onBack}
        className="btn-ghost-kinetic mb-8 inline-flex items-center gap-2 rounded-md border border-transparent px-2 py-1.5 text-sm font-medium text-[#555E68] hover:border-[#DFDFD7] hover:bg-[#FFFFFF] hover:text-[#14181F]"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to catalog
      </button>

      <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-14">
        {/* Left Sticky Gallery with interactive 3D object motion */}
        <div className="lg:col-span-7 lg:sticky lg:top-24">
          <div className="relative">
            <div className="product-depth-backing" aria-hidden="true" />
            <TiltStage
              maxTilt={6}
              className="hero-stage-shell overflow-hidden border border-[#DFDFD7] bg-[#ECECE8]"
            >
              <div className="aspect-[4/3] w-full overflow-hidden">
                <div
                  className="h-full w-full transition-transform duration-150 ease-out"
                  style={{
                    transform:
                      'translate3d(var(--obj-x, 0px), var(--obj-y, 0px), 0) scale(var(--obj-scale, 1))',
                    willChange: 'transform',
                  }}
                >
                  <ProductMedia imageKey={item.imageKey} alt={item.title} className="h-full w-full" />
                </div>
              </div>
            </TiltStage>
          </div>

          {item.specLines && item.specLines.length > 0 && (
            <div className="mt-8 grid grid-cols-1 gap-3 border-t border-[#DFDFD7] pt-6 sm:grid-cols-3">
              {item.specLines.map((spec) => (
                <div key={spec} className="text-sm text-[#555E68]">
                  {spec}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Contiguous Purchase Module */}
        <div className="rounded-2xl border border-[#DFDFD7] bg-[#FFFFFF] p-7 shadow-[0_14px_38px_-14px_rgba(20,24,31,0.14)] lg:col-span-5 lg:sticky lg:top-24">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#555E68]">
            <span>{CATEGORY_LABELS[item.category]}</span>
            <span aria-hidden="true">·</span>
            <span>{item.condition}</span>
            <span aria-hidden="true">·</span>
            <span>{item.source === 'store' ? 'Campus Store' : 'Student Resale'}</span>
            {item.negotiable && (
              <>
                <span aria-hidden="true">·</span>
                <span>Open to offers</span>
              </>
            )}
          </div>

          <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-[#14181F] [text-wrap:balance]">
            {item.title}
          </h1>

          <div className="mt-4 flex items-baseline gap-3">
            <span className="font-mono text-2xl font-semibold tabular-nums text-[#14181F]">
              {formatPrice(item.price)}
            </span>
            {showDiscount && (
              <span className="font-mono text-sm tabular-nums text-[#767F89] line-through">
                {formatPrice(item.originalPrice)}
              </span>
            )}
            <span
              className={`ml-auto text-xs font-medium ${
                isSold ? 'text-[#991B1B]' : item.status === 'reserved' ? 'text-[#92400E]' : 'text-[#166534]'
              }`}
            >
              {isSold ? 'Sold' : item.status === 'reserved' ? 'Reserved' : 'Available'}
            </span>
          </div>

          <p className="mt-5 text-[15px] leading-relaxed text-[#555E68]">
            {item.description}
          </p>

          {item.variants && item.variants.length > 0 && (
            <div className="mt-6 border-t border-[#ECECE8] pt-5">
              <p className="text-xs font-medium text-[#14181F]">Option</p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {item.variants.map((variant) => {
                  const active = selectedVariant === variant;
                  return (
                    <button
                      key={variant}
                      type="button"
                      onClick={() => setSelectedVariant(variant)}
                      className={`btn-ghost-kinetic rounded-md border px-3.5 py-2 text-xs font-medium ${
                        active
                          ? 'border-[#1B3B5F] bg-[#1B3B5F] text-white'
                          : 'border-[#DFDFD7] bg-[#FFFFFF] text-[#14181F] hover:border-[#1B3B5F]'
                      }`}
                    >
                      {variant}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="mt-6 space-y-2.5 border-t border-[#ECECE8] pt-5 text-sm text-[#555E68]">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 shrink-0 text-[#1B3B5F]" />
              <span>Pickup spot: {item.campusLocation}</span>
            </div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#1B3B5F]" />
              <span>
                {item.source === 'store'
                  ? 'Sold by QuadMarket Store · Verified checkout & easy exchange'
                  : `Listed by ${item.sellerName} · Meet on campus or pay via checkout`}
              </span>
            </div>
          </div>

          <div className="mt-7 flex flex-col gap-3">
            {isOwnListing ? (
              <div className="rounded-lg border border-[#ECECE8] bg-[#F6F6F3] p-4">
                <p className="text-xs font-medium text-[#555E68]">Manage your listing</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {!isSold && item.status !== 'reserved' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleStatusChange('reserved')}
                      className="btn-ghost-kinetic rounded-md border border-[#DFDFD7] bg-[#FFFFFF] px-3 py-2 text-xs font-medium text-[#14181F] hover:border-[#1B3B5F] disabled:opacity-50"
                    >
                      Mark Reserved
                    </button>
                  )}
                  {!isSold && (
                    <RippleButton
                      disabled={busy}
                      onClick={() => handleStatusChange('sold')}
                      className="btn-kinetic rounded-md bg-[#1B3B5F] px-3 py-2 text-xs font-medium text-white hover:bg-[#132C47] disabled:opacity-50"
                    >
                      Mark Sold
                    </RippleButton>
                  )}
                  {!isSold && item.status === 'reserved' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleStatusChange('available')}
                      className="btn-ghost-kinetic rounded-md border border-[#DFDFD7] bg-[#FFFFFF] px-3 py-2 text-xs font-medium text-[#14181F] hover:border-[#1B3B5F] disabled:opacity-50"
                    >
                      Re-list Available
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleDelete}
                    className="btn-ghost-kinetic ml-auto inline-flex items-center gap-1.5 rounded-md border border-[#DFDFD7] bg-[#FFFFFF] px-3 py-2 text-xs font-medium text-[#991B1B] hover:border-[#991B1B] disabled:opacity-50"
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
                  onClick={(e) => onAddToCart(item, selectedVariant, e.currentTarget)}
                  className="btn-kinetic w-full rounded-lg bg-[#1B3B5F] px-5 py-3 text-sm font-medium text-white hover:bg-[#132C47] disabled:cursor-not-allowed disabled:bg-[#CFCDC5] disabled:text-[#555E68]"
                >
                  {isSold ? 'Item Sold' : `Add to Bag · ${formatPrice(item.price)}`}
                </RippleButton>

                {item.source === 'resale' && !isSold && (
                  <button
                    type="button"
                    onClick={() => onMessageSeller(item)}
                    className="btn-ghost-kinetic inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#C8C8BE] bg-[#FFFFFF] px-5 py-3 text-sm font-medium text-[#14181F] hover:border-[#1B3B5F] hover:text-[#1B3B5F]"
                  >
                    <MessageSquare className="h-4 w-4" />
                    Message {item.sellerName}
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
