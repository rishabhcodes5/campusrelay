import { useEffect, useRef } from 'react';

export function AmbientBackdrop() {
  const spotRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let rafId = 0;
    let targetX = window.innerWidth * 0.5;
    let targetY = window.innerHeight * 0.3;
    let currentX = targetX;
    let currentY = targetY;

    const handleMove = (e: PointerEvent) => {
      targetX = e.clientX;
      targetY = e.clientY;
    };

    const tick = () => {
      currentX += (targetX - currentX) * 0.07;
      currentY += (targetY - currentY) * 0.07;
      if (spotRef.current) {
        spotRef.current.style.transform = `translate3d(${currentX - 280}px, ${currentY - 280}px, 0)`;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    window.addEventListener('pointermove', handleMove, { passive: true });
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {/* Slowly drifting architectural dot + grid texture */}
      <div className="ambient-grid absolute -inset-12 opacity-85" />

      {/* Subtle animated paper/stone grain overlay */}
      <div className="ambient-grain absolute -inset-8" />

      {/* Atmospheric drifting depth light planes */}
      <div className="ambient-orb-one absolute -top-28 -left-24 h-[520px] w-[520px] rounded-full" />
      <div className="ambient-orb-two absolute -right-24 bottom-0 h-[560px] w-[560px] rounded-full" />

      {/* Interactive pointer-tracking soft sheen */}
      <div
        ref={spotRef}
        className="absolute top-0 left-0 h-[560px] w-[560px] rounded-full opacity-75"
        style={{
          background:
            'radial-gradient(circle, rgba(27, 59, 95, 0.085) 0%, rgba(27, 59, 95, 0) 64%)',
          willChange: 'transform',
        }}
      />
    </div>
  );
}
