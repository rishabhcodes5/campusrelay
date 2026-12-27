import { useEffect, useRef } from 'react';
import {
  Bike,
  Bookmark,
  BookOpen,
  CreditCard,
  Gift,
  Headphones,
  Heart,
  Lamp,
  Laptop,
  Package,
  PenTool,
  Percent,
  Receipt,
  Shirt,
  ShoppingBag,
  ShoppingCart,
  Tag,
  Truck,
  Wallet,
  Watch,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

interface EmblemSpec {
  id: string;
  Icon: LucideIcon;
  top: string;
  left?: string;
  right?: string;
  size: number;
  ringSize: number;
  direction: 'cw' | 'ccw';
  spinSeconds: number;
  driftVariant: 'a' | 'b';
  driftSeconds: number;
  plane: 'far' | 'near';
  opacity: number;
  showRing?: boolean;
}

// 20 curated, airy revolving e-commerce & campus emblems around the margins and open corners
const EMBLEMS: EmblemSpec[] = [
  // Top band
  {
    id: 'bag-tl',
    Icon: ShoppingBag,
    top: '10%',
    left: '3%',
    size: 20,
    ringSize: 54,
    direction: 'cw',
    spinSeconds: 46,
    driftVariant: 'a',
    driftSeconds: 20,
    plane: 'near',
    opacity: 0.24,
    showRing: true,
  },
  {
    id: 'cart-top-l',
    Icon: ShoppingCart,
    top: '5%',
    left: '22%',
    size: 16,
    ringSize: 40,
    direction: 'ccw',
    spinSeconds: 58,
    driftVariant: 'b',
    driftSeconds: 25,
    plane: 'far',
    opacity: 0.16,
  },
  {
    id: 'heart-top-mid',
    Icon: Heart,
    top: '4%',
    left: '49%',
    size: 16,
    ringSize: 38,
    direction: 'cw',
    spinSeconds: 60,
    driftVariant: 'a',
    driftSeconds: 28,
    plane: 'far',
    opacity: 0.15,
  },
  {
    id: 'percent-top-r',
    Icon: Percent,
    top: '6%',
    right: '21%',
    size: 16,
    ringSize: 42,
    direction: 'cw',
    spinSeconds: 52,
    driftVariant: 'a',
    driftSeconds: 24,
    plane: 'far',
    opacity: 0.17,
    showRing: true,
  },
  {
    id: 'tag-tr',
    Icon: Tag,
    top: '12%',
    right: '3.2%',
    size: 19,
    ringSize: 52,
    direction: 'ccw',
    spinSeconds: 40,
    driftVariant: 'b',
    driftSeconds: 24,
    plane: 'near',
    opacity: 0.22,
    showRing: true,
  },

  // Upper-mid edges
  {
    id: 'wallet-uml',
    Icon: Wallet,
    top: '25%',
    left: '6.5%',
    size: 17,
    ringSize: 44,
    direction: 'ccw',
    spinSeconds: 50,
    driftVariant: 'b',
    driftSeconds: 22,
    plane: 'far',
    opacity: 0.18,
  },
  {
    id: 'laptop-umr',
    Icon: Laptop,
    top: '24%',
    right: '7%',
    size: 18,
    ringSize: 46,
    direction: 'cw',
    spinSeconds: 54,
    driftVariant: 'a',
    driftSeconds: 23,
    plane: 'far',
    opacity: 0.17,
    showRing: true,
  },

  // Mid edges
  {
    id: 'book-ml',
    Icon: BookOpen,
    top: '39%',
    left: '2%',
    size: 19,
    ringSize: 48,
    direction: 'ccw',
    spinSeconds: 54,
    driftVariant: 'b',
    driftSeconds: 26,
    plane: 'near',
    opacity: 0.2,
    showRing: true,
  },
  {
    id: 'bookmark-mil',
    Icon: Bookmark,
    top: '49%',
    left: '6%',
    size: 15,
    ringSize: 36,
    direction: 'cw',
    spinSeconds: 64,
    driftVariant: 'a',
    driftSeconds: 27,
    plane: 'far',
    opacity: 0.14,
  },
  {
    id: 'headphones-mr',
    Icon: Headphones,
    top: '37%',
    right: '2.2%',
    size: 20,
    ringSize: 56,
    direction: 'cw',
    spinSeconds: 48,
    driftVariant: 'a',
    driftSeconds: 21,
    plane: 'near',
    opacity: 0.22,
    showRing: true,
  },
  {
    id: 'watch-mir',
    Icon: Watch,
    top: '48%',
    right: '6.5%',
    size: 15,
    ringSize: 38,
    direction: 'ccw',
    spinSeconds: 62,
    driftVariant: 'b',
    driftSeconds: 25,
    plane: 'far',
    opacity: 0.15,
  },

  // Lower-mid edges
  {
    id: 'package-bl',
    Icon: Package,
    top: '62%',
    left: '2.8%',
    size: 21,
    ringSize: 54,
    direction: 'cw',
    spinSeconds: 42,
    driftVariant: 'a',
    driftSeconds: 23,
    plane: 'near',
    opacity: 0.23,
    showRing: true,
  },
  {
    id: 'lamp-lml',
    Icon: Lamp,
    top: '74%',
    left: '7.5%',
    size: 17,
    ringSize: 42,
    direction: 'cw',
    spinSeconds: 56,
    driftVariant: 'b',
    driftSeconds: 21,
    plane: 'far',
    opacity: 0.17,
  },
  {
    id: 'shirt-br',
    Icon: Shirt,
    top: '60%',
    right: '3%',
    size: 19,
    ringSize: 48,
    direction: 'ccw',
    spinSeconds: 50,
    driftVariant: 'b',
    driftSeconds: 19,
    plane: 'near',
    opacity: 0.2,
    showRing: true,
  },
  {
    id: 'gift-lmr',
    Icon: Gift,
    top: '72%',
    right: '8%',
    size: 17,
    ringSize: 42,
    direction: 'cw',
    spinSeconds: 48,
    driftVariant: 'a',
    driftSeconds: 24,
    plane: 'far',
    opacity: 0.16,
  },

  // Bottom band
  {
    id: 'bike-low-l',
    Icon: Bike,
    top: '85%',
    left: '3.5%',
    size: 20,
    ringSize: 52,
    direction: 'ccw',
    spinSeconds: 56,
    driftVariant: 'b',
    driftSeconds: 25,
    plane: 'near',
    opacity: 0.21,
    showRing: true,
  },
  {
    id: 'card-low-ml',
    Icon: CreditCard,
    top: '92%',
    left: '24%',
    size: 16,
    ringSize: 40,
    direction: 'cw',
    spinSeconds: 66,
    driftVariant: 'a',
    driftSeconds: 28,
    plane: 'far',
    opacity: 0.15,
  },
  {
    id: 'receipt-low-mid',
    Icon: Receipt,
    top: '91%',
    right: '40%',
    size: 16,
    ringSize: 38,
    direction: 'ccw',
    spinSeconds: 52,
    driftVariant: 'b',
    driftSeconds: 27,
    plane: 'far',
    opacity: 0.15,
    showRing: true,
  },
  {
    id: 'truck-low-r',
    Icon: Truck,
    top: '90%',
    right: '21%',
    size: 17,
    ringSize: 42,
    direction: 'cw',
    spinSeconds: 58,
    driftVariant: 'a',
    driftSeconds: 22,
    plane: 'far',
    opacity: 0.16,
  },
  {
    id: 'pen-low-r',
    Icon: PenTool,
    top: '82%',
    right: '3.8%',
    size: 19,
    ringSize: 50,
    direction: 'cw',
    spinSeconds: 44,
    driftVariant: 'a',
    driftSeconds: 22,
    plane: 'near',
    opacity: 0.21,
    showRing: true,
  },
];

export function AmbientBackdrop() {
  const imageRef = useRef<HTMLImageElement | null>(null);
  const farLayerRef = useRef<HTMLDivElement | null>(null);
  const nearLayerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let targetScroll = window.scrollY;
    let currentScroll = window.scrollY;
    let rafId = 0;

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      targetX = (e.clientX / window.innerWidth - 0.5) * 2;
      targetY = (e.clientY / window.innerHeight - 0.5) * 2;
    };

    const handleScroll = () => {
      targetScroll = window.scrollY;
    };

    const tick = () => {
      currentX += (targetX - currentX) * 0.045;
      currentY += (targetY - currentY) * 0.045;
      currentScroll += (targetScroll - currentScroll) * 0.06;

      const clampedScroll = Math.min(currentScroll, 2400) * 0.025;

      if (imageRef.current) {
        const bgX = currentX * -14;
        const bgY = currentY * -12 - clampedScroll;
        const bgRot = currentX * 0.6;
        imageRef.current.style.transform = `translate3d(${bgX.toFixed(2)}px, ${bgY.toFixed(2)}px, 0) scale(1.14) rotate(${bgRot.toFixed(2)}deg)`;
      }

      if (farLayerRef.current) {
        farLayerRef.current.style.transform = `translate3d(${(currentX * 14).toFixed(2)}px, ${(currentY * 12 - clampedScroll * 0.7).toFixed(2)}px, 0)`;
      }

      if (nearLayerRef.current) {
        nearLayerRef.current.style.transform = `translate3d(${(currentX * 26).toFixed(2)}px, ${(currentY * 22 - clampedScroll * 1.15).toFixed(2)}px, 0)`;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('scroll', handleScroll, { passive: true });
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('scroll', handleScroll);
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  const renderEmblem = (spec: EmblemSpec) => {
    const { Icon } = spec;
    const positionStyle = {
      top: spec.top,
      ...(spec.left ? { left: spec.left } : {}),
      ...(spec.right ? { right: spec.right } : {}),
      opacity: spec.opacity,
    };

    return (
      <div
        key={spec.id}
        className="absolute hidden sm:block"
        style={positionStyle}
      >
        <div
          className={spec.driftVariant === 'a' ? 'emblem-drift-a' : 'emblem-drift-b'}
          style={{ ['--drift-dur' as string]: `${spec.driftSeconds}s` }}
        >
          <div
            className={`flex items-center justify-center rounded-full ${
              spec.showRing
                ? 'border border-dashed border-[#6E5C48]/55 bg-[#F7F2E8]/45 backdrop-blur-[1px]'
                : ''
            } ${spec.direction === 'cw' ? 'emblem-spin-cw' : 'emblem-spin-ccw'}`}
            style={{
              width: `${spec.ringSize}px`,
              height: `${spec.ringSize}px`,
              ['--spin-dur' as string]: `${spec.spinSeconds}s`,
            }}
          >
            <Icon
              size={spec.size}
              strokeWidth={1.35}
              className="text-[#5F4F3E]"
            />
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#F4EFE6]"
    >
      {/* Attached sculpted plaster ring texture with smooth interactive parallax */}
      <img
        ref={imageRef}
        src="/assets/aistudio/download__4__b2af0a5f.jpg"
        alt=""
        referrerPolicy="no-referrer"
        className="absolute inset-0 h-full w-full object-cover opacity-[0.62]"
        style={{
          transform: 'translate3d(0, 0, 0) scale(1.14)',
          filter: 'sepia(0.18) saturate(0.85) contrast(0.95) brightness(1.01)',
          willChange: 'transform',
        }}
      />

      {/* Warm sunlit parchment tint & soft vignette */}
      <div className="plaster-paper-tint absolute inset-0" />
      <div className="plaster-warm-wash absolute inset-0" />

      {/* Far depth plane: slowly revolving e-commerce emblems */}
      <div
        ref={farLayerRef}
        className="absolute inset-0"
        style={{ willChange: 'transform' }}
      >
        {EMBLEMS.filter((e) => e.plane === 'far').map(renderEmblem)}
      </div>

      {/* Near depth plane: subtly faster parallax emblems */}
      <div
        ref={nearLayerRef}
        className="absolute inset-0"
        style={{ willChange: 'transform' }}
      >
        {EMBLEMS.filter((e) => e.plane === 'near').map(renderEmblem)}
      </div>
    </div>
  );
}
