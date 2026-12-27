import { useEffect, useRef } from 'react';
import {
  Backpack,
  Bike,
  Bookmark,
  BookOpen,
  Calculator,
  Camera,
  Coffee,
  CreditCard,
  Gift,
  GraduationCap,
  Headphones,
  Heart,
  KeyRound,
  Lamp,
  Laptop,
  MessageCircle,
  NotebookPen,
  Package,
  PenTool,
  Percent,
  Receipt,
  Repeat2,
  Shirt,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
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
  mobileVisible?: boolean;
}

// 30 clearly visible revolving campus & commerce emblems balanced across margins and depth planes
const EMBLEMS: EmblemSpec[] = [
  // Top band
  {
    id: 'bag-tl',
    Icon: ShoppingBag,
    top: '8%',
    left: '2.5%',
    size: 24,
    ringSize: 60,
    direction: 'cw',
    spinSeconds: 42,
    driftVariant: 'a',
    driftSeconds: 18,
    plane: 'near',
    opacity: 0.48,
    showRing: true,
    mobileVisible: true,
  },
  {
    id: 'grad-top-l',
    Icon: GraduationCap,
    top: '13%',
    left: '14%',
    size: 20,
    ringSize: 48,
    direction: 'ccw',
    spinSeconds: 54,
    driftVariant: 'b',
    driftSeconds: 22,
    plane: 'far',
    opacity: 0.34,
    showRing: true,
  },
  {
    id: 'cart-top-midl',
    Icon: ShoppingCart,
    top: '5%',
    left: '29%',
    size: 20,
    ringSize: 48,
    direction: 'ccw',
    spinSeconds: 48,
    driftVariant: 'b',
    driftSeconds: 24,
    plane: 'far',
    opacity: 0.35,
    showRing: true,
  },
  {
    id: 'heart-top-mid',
    Icon: Heart,
    top: '4%',
    left: '50%',
    size: 19,
    ringSize: 44,
    direction: 'cw',
    spinSeconds: 56,
    driftVariant: 'a',
    driftSeconds: 25,
    plane: 'far',
    opacity: 0.32,
  },
  {
    id: 'percent-top-r',
    Icon: Percent,
    top: '6%',
    right: '24%',
    size: 20,
    ringSize: 48,
    direction: 'cw',
    spinSeconds: 46,
    driftVariant: 'a',
    driftSeconds: 21,
    plane: 'far',
    opacity: 0.36,
    showRing: true,
  },
  {
    id: 'relay-top-r',
    Icon: Repeat2,
    top: '16%',
    right: '13%',
    size: 21,
    ringSize: 50,
    direction: 'cw',
    spinSeconds: 38,
    driftVariant: 'b',
    driftSeconds: 19,
    plane: 'near',
    opacity: 0.38,
    showRing: true,
  },
  {
    id: 'tag-tr',
    Icon: Tag,
    top: '9%',
    right: '2.5%',
    size: 23,
    ringSize: 58,
    direction: 'ccw',
    spinSeconds: 36,
    driftVariant: 'b',
    driftSeconds: 20,
    plane: 'near',
    opacity: 0.46,
    showRing: true,
    mobileVisible: true,
  },

  // Upper-mid edges
  {
    id: 'wallet-uml',
    Icon: Wallet,
    top: '24%',
    left: '5%',
    size: 21,
    ringSize: 50,
    direction: 'ccw',
    spinSeconds: 44,
    driftVariant: 'b',
    driftSeconds: 20,
    plane: 'near',
    opacity: 0.42,
    showRing: true,
  },
  {
    id: 'notebook-uml2',
    Icon: NotebookPen,
    top: '29%',
    left: '12%',
    size: 19,
    ringSize: 44,
    direction: 'cw',
    spinSeconds: 58,
    driftVariant: 'a',
    driftSeconds: 23,
    plane: 'far',
    opacity: 0.33,
  },
  {
    id: 'laptop-umr',
    Icon: Laptop,
    top: '25%',
    right: '4.5%',
    size: 22,
    ringSize: 54,
    direction: 'cw',
    spinSeconds: 48,
    driftVariant: 'a',
    driftSeconds: 21,
    plane: 'near',
    opacity: 0.42,
    showRing: true,
  },
  {
    id: 'camera-umr2',
    Icon: Camera,
    top: '31%',
    right: '11.5%',
    size: 19,
    ringSize: 46,
    direction: 'ccw',
    spinSeconds: 52,
    driftVariant: 'b',
    driftSeconds: 25,
    plane: 'far',
    opacity: 0.33,
    showRing: true,
  },

  // Mid edges
  {
    id: 'book-ml',
    Icon: BookOpen,
    top: '40%',
    left: '1.8%',
    size: 23,
    ringSize: 56,
    direction: 'ccw',
    spinSeconds: 46,
    driftVariant: 'b',
    driftSeconds: 22,
    plane: 'near',
    opacity: 0.46,
    showRing: true,
    mobileVisible: true,
  },
  {
    id: 'calc-ml2',
    Icon: Calculator,
    top: '48%',
    left: '8.5%',
    size: 19,
    ringSize: 44,
    direction: 'cw',
    spinSeconds: 56,
    driftVariant: 'a',
    driftSeconds: 24,
    plane: 'far',
    opacity: 0.34,
    showRing: true,
  },
  {
    id: 'bookmark-mil',
    Icon: Bookmark,
    top: '55%',
    left: '3.2%',
    size: 19,
    ringSize: 46,
    direction: 'cw',
    spinSeconds: 52,
    driftVariant: 'a',
    driftSeconds: 26,
    plane: 'far',
    opacity: 0.35,
  },
  {
    id: 'headphones-mr',
    Icon: Headphones,
    top: '39%',
    right: '1.8%',
    size: 24,
    ringSize: 60,
    direction: 'cw',
    spinSeconds: 42,
    driftVariant: 'a',
    driftSeconds: 19,
    plane: 'near',
    opacity: 0.46,
    showRing: true,
    mobileVisible: true,
  },
  {
    id: 'chat-mr2',
    Icon: MessageCircle,
    top: '49%',
    right: '8%',
    size: 19,
    ringSize: 44,
    direction: 'ccw',
    spinSeconds: 50,
    driftVariant: 'b',
    driftSeconds: 22,
    plane: 'far',
    opacity: 0.34,
    showRing: true,
  },
  {
    id: 'watch-mir',
    Icon: Watch,
    top: '56%',
    right: '3%',
    size: 20,
    ringSize: 48,
    direction: 'ccw',
    spinSeconds: 54,
    driftVariant: 'b',
    driftSeconds: 23,
    plane: 'far',
    opacity: 0.36,
    showRing: true,
  },

  // Lower-mid edges
  {
    id: 'package-bl',
    Icon: Package,
    top: '65%',
    left: '2.2%',
    size: 24,
    ringSize: 58,
    direction: 'cw',
    spinSeconds: 38,
    driftVariant: 'a',
    driftSeconds: 20,
    plane: 'near',
    opacity: 0.46,
    showRing: true,
    mobileVisible: true,
  },
  {
    id: 'backpack-lml',
    Icon: Backpack,
    top: '72%',
    left: '10.5%',
    size: 20,
    ringSize: 48,
    direction: 'ccw',
    spinSeconds: 50,
    driftVariant: 'b',
    driftSeconds: 24,
    plane: 'far',
    opacity: 0.34,
    showRing: true,
  },
  {
    id: 'lamp-lml2',
    Icon: Lamp,
    top: '79%',
    left: '4.5%',
    size: 21,
    ringSize: 50,
    direction: 'cw',
    spinSeconds: 48,
    driftVariant: 'b',
    driftSeconds: 19,
    plane: 'near',
    opacity: 0.4,
    showRing: true,
  },
  {
    id: 'shirt-br',
    Icon: Shirt,
    top: '64%',
    right: '2.5%',
    size: 23,
    ringSize: 56,
    direction: 'ccw',
    spinSeconds: 44,
    driftVariant: 'b',
    driftSeconds: 18,
    plane: 'near',
    opacity: 0.46,
    showRing: true,
    mobileVisible: true,
  },
  {
    id: 'coffee-lmr',
    Icon: Coffee,
    top: '71%',
    right: '11%',
    size: 19,
    ringSize: 46,
    direction: 'cw',
    spinSeconds: 52,
    driftVariant: 'a',
    driftSeconds: 23,
    plane: 'far',
    opacity: 0.34,
  },
  {
    id: 'gift-lmr2',
    Icon: Gift,
    top: '77%',
    right: '5.5%',
    size: 21,
    ringSize: 50,
    direction: 'cw',
    spinSeconds: 44,
    driftVariant: 'a',
    driftSeconds: 22,
    plane: 'far',
    opacity: 0.38,
    showRing: true,
  },

  // Bottom band
  {
    id: 'bike-low-l',
    Icon: Bike,
    top: '88%',
    left: '2.8%',
    size: 24,
    ringSize: 58,
    direction: 'ccw',
    spinSeconds: 46,
    driftVariant: 'b',
    driftSeconds: 21,
    plane: 'near',
    opacity: 0.45,
    showRing: true,
    mobileVisible: true,
  },
  {
    id: 'key-low-ml',
    Icon: KeyRound,
    top: '86%',
    left: '16%',
    size: 19,
    ringSize: 44,
    direction: 'cw',
    spinSeconds: 58,
    driftVariant: 'a',
    driftSeconds: 24,
    plane: 'far',
    opacity: 0.33,
    showRing: true,
  },
  {
    id: 'card-low-ml2',
    Icon: CreditCard,
    top: '93%',
    left: '29%',
    size: 20,
    ringSize: 46,
    direction: 'cw',
    spinSeconds: 54,
    driftVariant: 'a',
    driftSeconds: 26,
    plane: 'far',
    opacity: 0.34,
    showRing: true,
  },
  {
    id: 'sparkle-low-mid',
    Icon: Sparkles,
    top: '92%',
    left: '48%',
    size: 18,
    ringSize: 42,
    direction: 'ccw',
    spinSeconds: 48,
    driftVariant: 'b',
    driftSeconds: 22,
    plane: 'far',
    opacity: 0.32,
  },
  {
    id: 'receipt-low-mid',
    Icon: Receipt,
    top: '91%',
    right: '31%',
    size: 19,
    ringSize: 46,
    direction: 'ccw',
    spinSeconds: 48,
    driftVariant: 'b',
    driftSeconds: 24,
    plane: 'far',
    opacity: 0.35,
    showRing: true,
  },
  {
    id: 'truck-low-r',
    Icon: Truck,
    top: '90%',
    right: '16%',
    size: 20,
    ringSize: 48,
    direction: 'cw',
    spinSeconds: 50,
    driftVariant: 'a',
    driftSeconds: 21,
    plane: 'far',
    opacity: 0.36,
    showRing: true,
  },
  {
    id: 'pen-low-r',
    Icon: PenTool,
    top: '85%',
    right: '2.8%',
    size: 23,
    ringSize: 56,
    direction: 'cw',
    spinSeconds: 40,
    driftVariant: 'a',
    driftSeconds: 20,
    plane: 'near',
    opacity: 0.45,
    showRing: true,
    mobileVisible: true,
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
        farLayerRef.current.style.transform = `translate3d(${(currentX * 15).toFixed(2)}px, ${(currentY * 13 - clampedScroll * 0.7).toFixed(2)}px, 0)`;
      }

      if (nearLayerRef.current) {
        nearLayerRef.current.style.transform = `translate3d(${(currentX * 28).toFixed(2)}px, ${(currentY * 24 - clampedScroll * 1.15).toFixed(2)}px, 0)`;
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
        className={spec.mobileVisible ? 'absolute block' : 'absolute hidden sm:block'}
        style={positionStyle}
      >
        <div
          className={spec.driftVariant === 'a' ? 'emblem-drift-a' : 'emblem-drift-b'}
          style={{ ['--drift-dur' as string]: `${spec.driftSeconds}s` }}
        >
          <div
            className={`flex items-center justify-center rounded-full ${
              spec.showRing
                ? 'border-[1.4px] border-dashed border-[#5A4836]/75 bg-[#FBF6EC]/70 shadow-[0_6px_16px_-8px_rgba(43,36,30,0.22)] backdrop-blur-[1.5px]'
                : 'bg-[#FBF6EC]/45'
            } ${spec.direction === 'cw' ? 'emblem-spin-cw' : 'emblem-spin-ccw'}`}
            style={{
              width: `${spec.ringSize}px`,
              height: `${spec.ringSize}px`,
              ['--spin-dur' as string]: `${spec.spinSeconds}s`,
            }}
          >
            <Icon
              size={spec.size}
              strokeWidth={1.65}
              className="text-[#493A2B]"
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

      {/* Far depth plane: slowly revolving campus & commerce emblems */}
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
