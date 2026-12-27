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
    setRipples((prev) => [...prev.slice(-2), { id, x, y }]);
    window.setTimeout(() => {
      setRipples((prev) => prev.filter((r) => r.id !== id));
    }, 500);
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

// Restrained physical tilt + inner parallax object shift on pointer hover (no plastic glare)
export function TiltStage({
  children,
  className = '',
  maxTilt = 3.5,
}: TiltStageProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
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
    const shiftX = (px - 0.5) * 9;
    const shiftY = (py - 0.5) * 7;

    el.style.transform = `perspective(1200px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) translate3d(0, -3px, 0)`;
    el.style.setProperty('--obj-x', `${shiftX.toFixed(1)}px`);
    el.style.setProperty('--obj-y', `${shiftY.toFixed(1)}px`);
    el.style.setProperty('--obj-scale', '1.03');
  };

  const handlePointerEnter = () => setInteracting(true);

  const handlePointerLeave = () => {
    setInteracting(false);
    const el = stageRef.current;
    if (el) {
      el.style.transform = 'perspective(1200px) rotateX(0deg) rotateY(0deg) translate3d(0, 0, 0)';
      el.style.setProperty('--obj-x', '0px');
      el.style.setProperty('--obj-y', '0px');
      el.style.setProperty('--obj-scale', '1');
    }
  };

  return (
    <div
      ref={stageRef}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`relative ${className}`}
      style={{
        transition: interacting
          ? 'transform 110ms ease-out, box-shadow 220ms cubic-bezier(0.22, 1, 0.36, 1)'
          : 'transform 380ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 220ms cubic-bezier(0.22, 1, 0.36, 1)',
      }}
    >
      {children}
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
          el.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(0.22)`;
          el.style.opacity = '0.2';
        });
      }}
      className="fixed h-14 w-18 overflow-hidden rounded-md border border-[#DDD3C4] bg-[#FCF9F4] shadow-xl"
      style={{
        left: `${item.startX - 36}px`,
        top: `${item.startY - 28}px`,
        opacity: 1,
        transform: 'translate3d(0, 0, 0) scale(1)',
        transition:
          'transform 480ms cubic-bezier(0.22, 1, 0.36, 1), opacity 480ms ease-in',
      }}
    >
      <ProductMedia imageKey={item.imageKey} alt={item.title} className="h-full w-full" />
    </div>
  );
}
