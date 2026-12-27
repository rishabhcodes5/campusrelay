import { useEffect, useRef } from 'react';
import {
  Award,
  Backpack,
  Bike,
  Bookmark,
  BookOpen,
  Calculator,
  Camera,
  Coffee,
  Compass,
  CreditCard,
  Gift,
  Glasses,
  GraduationCap,
  Headphones,
  Heart,
  KeyRound,
  Lamp,
  Laptop,
  Lightbulb,
  MessageCircle,
  Music,
  NotebookPen,
  Package,
  Palette,
  PenTool,
  Percent,
  Receipt,
  Repeat2,
  Ruler,
  Scissors,
  Shirt,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Star,
  Tag,
  Ticket,
  Truck,
  Wallet,
  Watch,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

interface EmblemSpec {
  id: string;
  Icon: LucideIcon;
  top: string;
  left: string;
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

// 40 revolving campus & commerce emblems distributed evenly across the ENTIRE page (edges + middle)
const EMBLEMS: EmblemSpec[] = [
  // Row 1 (Top: 4% – 13%)
  { id: 'r1-1', Icon: ShoppingBag, top: '6%', left: '4%', size: 22, ringSize: 54, direction: 'cw', spinSeconds: 42, driftVariant: 'a', driftSeconds: 18, plane: 'near', opacity: 0.42, showRing: true, mobileVisible: true },
  { id: 'r1-2', Icon: GraduationCap, top: '11%', left: '19%', size: 19, ringSize: 46, direction: 'ccw', spinSeconds: 50, driftVariant: 'b', driftSeconds: 22, plane: 'far', opacity: 0.34, showRing: true },
  { id: 'r1-3', Icon: ShoppingCart, top: '5%', left: '34%', size: 19, ringSize: 46, direction: 'cw', spinSeconds: 48, driftVariant: 'a', driftSeconds: 20, plane: 'far', opacity: 0.32, showRing: true, mobileVisible: true },
  { id: 'r1-4', Icon: Heart, top: '10%', left: '49%', size: 19, ringSize: 44, direction: 'ccw', spinSeconds: 54, driftVariant: 'b', driftSeconds: 24, plane: 'far', opacity: 0.32 },
  { id: 'r1-5', Icon: Percent, top: '5%', left: '64%', size: 19, ringSize: 46, direction: 'cw', spinSeconds: 46, driftVariant: 'a', driftSeconds: 21, plane: 'far', opacity: 0.34, showRing: true, mobileVisible: true },
  { id: 'r1-6', Icon: Repeat2, top: '12%', left: '79%', size: 20, ringSize: 48, direction: 'ccw', spinSeconds: 40, driftVariant: 'b', driftSeconds: 19, plane: 'near', opacity: 0.38, showRing: true },
  { id: 'r1-7', Icon: Tag, top: '6%', left: '93%', size: 21, ringSize: 52, direction: 'cw', spinSeconds: 38, driftVariant: 'a', driftSeconds: 20, plane: 'near', opacity: 0.42, showRing: true, mobileVisible: true },

  // Row 2 (Upper-Mid: 20% – 29%)
  { id: 'r2-1', Icon: Wallet, top: '22%', left: '8%', size: 20, ringSize: 48, direction: 'ccw', spinSeconds: 44, driftVariant: 'b', driftSeconds: 20, plane: 'near', opacity: 0.38, showRing: true, mobileVisible: true },
  { id: 'r2-2', Icon: NotebookPen, top: '27%', left: '24%', size: 19, ringSize: 46, direction: 'cw', spinSeconds: 56, driftVariant: 'a', driftSeconds: 23, plane: 'far', opacity: 0.30, showRing: true },
  { id: 'r2-3', Icon: Lightbulb, top: '21%', left: '40%', size: 19, ringSize: 44, direction: 'ccw', spinSeconds: 52, driftVariant: 'b', driftSeconds: 25, plane: 'far', opacity: 0.30 },
  { id: 'r2-4', Icon: Star, top: '26%', left: '56%', size: 19, ringSize: 46, direction: 'cw', spinSeconds: 46, driftVariant: 'a', driftSeconds: 22, plane: 'far', opacity: 0.32, showRing: true, mobileVisible: true },
  { id: 'r2-5', Icon: Camera, top: '21%', left: '72%', size: 20, ringSize: 48, direction: 'ccw', spinSeconds: 50, driftVariant: 'b', driftSeconds: 21, plane: 'near', opacity: 0.36, showRing: true },
  { id: 'r2-6', Icon: Laptop, top: '26%', left: '88%', size: 21, ringSize: 52, direction: 'cw', spinSeconds: 44, driftVariant: 'a', driftSeconds: 19, plane: 'near', opacity: 0.40, showRing: true, mobileVisible: true },

  // Row 3 (Center-Upper: 36% – 45%)
  { id: 'r3-1', Icon: BookOpen, top: '38%', left: '3%', size: 21, ringSize: 52, direction: 'cw', spinSeconds: 46, driftVariant: 'a', driftSeconds: 21, plane: 'near', opacity: 0.42, showRing: true, mobileVisible: true },
  { id: 'r3-2', Icon: Calculator, top: '43%', left: '17%', size: 19, ringSize: 46, direction: 'ccw', spinSeconds: 54, driftVariant: 'b', driftSeconds: 24, plane: 'far', opacity: 0.31, showRing: true },
  { id: 'r3-3', Icon: Glasses, top: '37%', left: '33%', size: 19, ringSize: 44, direction: 'cw', spinSeconds: 58, driftVariant: 'a', driftSeconds: 26, plane: 'far', opacity: 0.29 },
  { id: 'r3-4', Icon: Compass, top: '43%', left: '49%', size: 20, ringSize: 48, direction: 'ccw', spinSeconds: 42, driftVariant: 'b', driftSeconds: 20, plane: 'near', opacity: 0.32, showRing: true, mobileVisible: true },
  { id: 'r3-5', Icon: Music, top: '37%', left: '65%', size: 19, ringSize: 44, direction: 'cw', spinSeconds: 50, driftVariant: 'a', driftSeconds: 23, plane: 'far', opacity: 0.29 },
  { id: 'r3-6', Icon: MessageCircle, top: '43%', left: '81%', size: 19, ringSize: 46, direction: 'ccw', spinSeconds: 48, driftVariant: 'b', driftSeconds: 22, plane: 'far', opacity: 0.34, showRing: true },
  { id: 'r3-7', Icon: Headphones, top: '38%', left: '94%', size: 22, ringSize: 54, direction: 'cw', spinSeconds: 40, driftVariant: 'a', driftSeconds: 18, plane: 'near', opacity: 0.42, showRing: true, mobileVisible: true },

  // Row 4 (Center-Lower: 53% – 62%)
  { id: 'r4-1', Icon: Bookmark, top: '55%', left: '7%', size: 19, ringSize: 46, direction: 'ccw', spinSeconds: 52, driftVariant: 'b', driftSeconds: 25, plane: 'far', opacity: 0.34, showRing: true },
  { id: 'r4-2', Icon: Palette, top: '60%', left: '23%', size: 19, ringSize: 44, direction: 'cw', spinSeconds: 48, driftVariant: 'a', driftSeconds: 21, plane: 'near', opacity: 0.32 },
  { id: 'r4-3', Icon: Ruler, top: '54%', left: '39%', size: 19, ringSize: 46, direction: 'ccw', spinSeconds: 56, driftVariant: 'b', driftSeconds: 24, plane: 'far', opacity: 0.30, showRing: true, mobileVisible: true },
  { id: 'r4-4', Icon: Award, top: '60%', left: '55%', size: 19, ringSize: 44, direction: 'cw', spinSeconds: 46, driftVariant: 'a', driftSeconds: 22, plane: 'far', opacity: 0.30 },
  { id: 'r4-5', Icon: Scissors, top: '54%', left: '71%', size: 19, ringSize: 46, direction: 'ccw', spinSeconds: 52, driftVariant: 'b', driftSeconds: 23, plane: 'far', opacity: 0.31, showRing: true },
  { id: 'r4-6', Icon: Watch, top: '59%', left: '87%', size: 20, ringSize: 48, direction: 'cw', spinSeconds: 44, driftVariant: 'a', driftSeconds: 20, plane: 'near', opacity: 0.38, showRing: true, mobileVisible: true },

  // Row 5 (Lower-Mid: 70% – 79%)
  { id: 'r5-1', Icon: Package, top: '71%', left: '3%', size: 22, ringSize: 54, direction: 'cw', spinSeconds: 38, driftVariant: 'a', driftSeconds: 19, plane: 'near', opacity: 0.42, showRing: true, mobileVisible: true },
  { id: 'r5-2', Icon: Backpack, top: '76%', left: '18%', size: 20, ringSize: 48, direction: 'ccw', spinSeconds: 48, driftVariant: 'b', driftSeconds: 23, plane: 'far', opacity: 0.33, showRing: true },
  { id: 'r5-3', Icon: Ticket, top: '71%', left: '34%', size: 19, ringSize: 44, direction: 'cw', spinSeconds: 54, driftVariant: 'a', driftSeconds: 25, plane: 'far', opacity: 0.30 },
  { id: 'r5-4', Icon: Sparkles, top: '77%', left: '50%', size: 19, ringSize: 46, direction: 'ccw', spinSeconds: 44, driftVariant: 'b', driftSeconds: 21, plane: 'near', opacity: 0.32, showRing: true, mobileVisible: true },
  { id: 'r5-5', Icon: Coffee, top: '71%', left: '66%', size: 19, ringSize: 46, direction: 'cw', spinSeconds: 50, driftVariant: 'a', driftSeconds: 22, plane: 'far', opacity: 0.32, showRing: true },
  { id: 'r5-6', Icon: Gift, top: '76%', left: '81%', size: 20, ringSize: 48, direction: 'ccw', spinSeconds: 46, driftVariant: 'b', driftSeconds: 20, plane: 'far', opacity: 0.36, showRing: true },
  { id: 'r5-7', Icon: Shirt, top: '70%', left: '94%', size: 21, ringSize: 52, direction: 'cw', spinSeconds: 42, driftVariant: 'a', driftSeconds: 18, plane: 'near', opacity: 0.42, showRing: true, mobileVisible: true },

  // Row 6 (Bottom: 86% – 94%)
  { id: 'r6-1', Icon: Bike, top: '89%', left: '4%', size: 22, ringSize: 54, direction: 'ccw', spinSeconds: 46, driftVariant: 'b', driftSeconds: 21, plane: 'near', opacity: 0.42, showRing: true, mobileVisible: true },
  { id: 'r6-2', Icon: Lamp, top: '86%', left: '19%', size: 19, ringSize: 46, direction: 'cw', spinSeconds: 52, driftVariant: 'a', driftSeconds: 23, plane: 'far', opacity: 0.34, showRing: true },
  { id: 'r6-3', Icon: KeyRound, top: '92%', left: '34%', size: 19, ringSize: 44, direction: 'ccw', spinSeconds: 56, driftVariant: 'b', driftSeconds: 25, plane: 'far', opacity: 0.32, showRing: true, mobileVisible: true },
  { id: 'r6-4', Icon: CreditCard, top: '88%', left: '49%', size: 19, ringSize: 46, direction: 'cw', spinSeconds: 48, driftVariant: 'a', driftSeconds: 22, plane: 'far', opacity: 0.33, showRing: true },
  { id: 'r6-5', Icon: Receipt, top: '92%', left: '64%', size: 19, ringSize: 46, direction: 'ccw', spinSeconds: 50, driftVariant: 'b', driftSeconds: 24, plane: 'far', opacity: 0.34, showRing: true, mobileVisible: true },
  { id: 'r6-6', Icon: Truck, top: '87%', left: '79%', size: 20, ringSize: 48, direction: 'cw', spinSeconds: 46, driftVariant: 'a', driftSeconds: 20, plane: 'near', opacity: 0.37, showRing: true },
  { id: 'r6-7', Icon: PenTool, top: '90%', left: '93%', size: 21, ringSize: 52, direction: 'ccw', spinSeconds: 40, driftVariant: 'b', driftSeconds: 19, plane: 'near', opacity: 0.42, showRing: true, mobileVisible: true },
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
    const isCoarsePointer =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(pointer: coarse)').matches;
    // Skip continuous JS parallax loop on touch phones to keep scrolling locked at 60fps and save battery
    if (prefersReduced || isCoarsePointer) return;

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
      left: spec.left,
      opacity: spec.opacity,
      transform: 'translate(-50%, -50%)',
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
                ? 'border-[1.4px] border-dashed border-[#5A4836]/70 bg-[#FBF6EC]/72 sm:bg-[#FBF6EC]/68 sm:shadow-[0_6px_16px_-8px_rgba(43,36,30,0.2)] sm:backdrop-blur-[1px]'
                : 'bg-[#FBF6EC]/48'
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
        decoding="async"
        referrerPolicy="no-referrer"
        className="absolute inset-0 h-full w-full object-cover opacity-[0.62]"
        style={{
          transform: 'translate3d(0, 0, 0) scale(1.08)',
          filter: 'sepia(0.18) saturate(0.85) contrast(0.95) brightness(1.01)',
        }}
      />

      {/* Warm sunlit parchment tint & soft vignette */}
      <div className="plaster-paper-tint absolute inset-0" />
      <div className="plaster-warm-wash absolute inset-0" />

      {/* Far depth plane: slowly revolving campus & commerce emblems */}
      <div ref={farLayerRef} className="absolute inset-0">
        {EMBLEMS.filter((e) => e.plane === 'far').map(renderEmblem)}
      </div>

      {/* Near depth plane: subtly faster parallax emblems */}
      <div ref={nearLayerRef} className="absolute inset-0">
        {EMBLEMS.filter((e) => e.plane === 'near').map(renderEmblem)}
      </div>
    </div>
  );
}
