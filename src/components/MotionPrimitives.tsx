import { useRef, useState } from 'react';
import type { MouseEvent, PointerEvent, ReactNode } from 'react';
import { ProductMedia } from './ProductMedia';
import type { ImageKey } from '../types/marketplace';

interface RippleItem {
  id: number;
  x: number;
  y: number;
}

interface RippleButtonProps {
  children: ReactNode;
  className?: string;
  onClick?: (e: MouseEvent<HTMLButtonElement>) => void;
  disabled?: boolean;
  type?: 'button' | 'submit' | 'reset';
  ariaLabel?: string;
  form?: string;
}

export function RippleButton({
  children,
  className = '',
  onClick,
  disabled = false,
  type = 'button',
  ariaLabel,
  form,
}: RippleButtonProps) {
  const [ripples, setRipples] = useState<RippleItem[]>([]);
  const nextIdRef = useRef(0);

  const handleClick = (e: MouseEvent<HTMLButtonElement>) => {
    if (disabled) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const id = nextIdRef.current++;
    setRipples((prev) => [...prev.slice(-3), { id, x, y }]);
    window.setTimeout(() => {
      setRipples((prev) => prev.filter((r) => r.id !== id));
    }, 560);
    onClick?.(e);
  };

  return (
    <button
      type={type}
      form={form}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={handleClick}
      className={className}
    >
      {children}
      {ripples.map((r) => (
        <span
          key={r.id}
          aria-hidden="true"
          className="ripple-dot"
          style={{ left: `${r.x}px`, top: `${r.y}px` }}
        />
      ))}
    </button>
  );
}

interface TiltStageProps {
  children: ReactNode;
  className?: string;
  maxTilt?: number;
  glare?: boolean;
}

export function TiltStage({
  children,
  className = '',
  maxTilt = 8,
  glare = true,
}: TiltStageProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const glareRef = useRef<HTMLDivElement | null>(null);
  const [interacting, setInteracting] = useState(false);

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const rotY = (px - 0.5) * maxTilt * 2;
    const rotX = (0.5 - py) * maxTilt * 2;
    const shiftX = (px - 0.5) * 14;
    const shiftY = (py - 0.5) * 10;

    el.style.transform = `perspective(1000px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) translate3d(0, -4px, 0)`;
    el.style.setProperty('--obj-x', `${shiftX.toFixed(1)}px`);
    el.style.setProperty('--obj-y', `${shiftY.toFixed(1)}px`);
    el.style.setProperty('--obj-scale', '1.045');

    if (glare && glareRef.current) {
      glareRef.current.style.opacity = '1';
      glareRef.current.style.background = `radial-gradient(circle at ${(px * 100).toFixed(1)}% ${(py * 100).toFixed(1)}%, rgba(255,255,255,0.34) 0%, rgba(255,255,255,0) 58%)`;
    }
  };

  const handlePointerEnter = () => setInteracting(true);

  const handlePointerLeave = () => {
    setInteracting(false);
    const el = stageRef.current;
    if (el) {
      el.style.transform = 'perspective(1000px) rotateX(0deg) rotateY(0deg) translate3d(0, 0, 0)';
      el.style.setProperty('--obj-x', '0px');
      el.style.setProperty('--obj-y', '0px');
      el.style.setProperty('--obj-scale', '1');
    }
    if (glareRef.current) {
      glareRef.current.style.opacity = '0';
    }
  };

  return (
    <div
      ref={stageRef}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      data-interacting={interacting ? 'true' : 'false'}
      className={`relative ${className}`}
      style={{
        transition: interacting
          ? 'transform 90ms ease-out, box-shadow 260ms cubic-bezier(0.16, 1, 0.3, 1)'
          : 'transform 420ms cubic-bezier(0.16, 1, 0.3, 1), box-shadow 260ms cubic-bezier(0.16, 1, 0.3, 1)',
      }}
    >
      {children}
      {glare && (
        <div
          ref={glareRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-0 transition-opacity duration-200"
        />
      )}
    </div>
  );
}

export interface FlyingItem {
  id: number;
  imageKey: ImageKey;
  title: string;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
}

export function FlyingCartOverlay({ items }: { items: FlyingItem[] }) {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[70] overflow-hidden">
      {items.map((item) => (
        <FlyingThumb key={item.id} item={item} />
      ))}
    </div>
  );
}

function FlyingThumb({ item }: { item: FlyingItem }) {
  const ref = useRef<HTMLDivElement | null>(null);

  return (
    <div
      ref={(el) => {
        if (!el || ref.current) return;
        ref.current = el;
        window.requestAnimationFrame(() => {
          const dx = item.targetX - item.startX;
          const dy = item.targetY - item.startY;
          el.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(0.22) rotate(10deg)`;
          el.style.opacity = '0.25';
        });
      }}
      className="fixed h-16 w-20 overflow-hidden rounded-lg border border-white/80 bg-[#FFFFFF] shadow-2xl"
      style={{
        left: `${item.startX - 40}px`,
        top: `${item.startY - 32}px`,
        opacity: 1,
        transform: 'translate3d(0, 0, 0) scale(1)',
        transition:
          'transform 540ms cubic-bezier(0.22, 1, 0.36, 1), opacity 540ms ease-in',
      }}
    >
      <ProductMedia imageKey={item.imageKey} alt={item.title} className="h-full w-full" />
    </div>
  );
}
