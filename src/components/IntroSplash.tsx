import { useEffect, useRef, useState } from 'react';

interface IntroSplashProps {
  onReveal: () => void;
  onDone: () => void;
}

interface PuffSpec {
  xBase: number;
  yFrac: number;
  scale: number;
  driftX: number;
  driftY: number;
  alpha: number;
  phase: number;
  sprite: 'dark' | 'soft';
}

function createRadialSprite(
  size: number,
  stops: Array<[number, string]>
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  if (g) {
    const half = size / 2;
    const grad = g.createRadialGradient(half, half, size * 0.04, half, half, half);
    stops.forEach(([pos, color]) => grad.addColorStop(pos, color));
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
  }
  return c;
}

/**
 * Full-screen liquid-ink & smoke reveal introducing "CampusRelay".
 * Uses pre-baked offscreen sprites and smooth quadratic contours for
 * locked 60fps playback with zero frame drops or flashing.
 */
export function IntroSplash({ onReveal, onDone }: IntroSplashProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onRevealRef = useRef(onReveal);
  const onDoneRef = useRef(onDone);
  const revealedRef = useRef(false);
  const doneRef = useRef(false);
  const skipTriggerRef = useRef<(() => void) | null>(null);

  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    onRevealRef.current = onReveal;
    onDoneRef.current = onDone;
  }, [onReveal, onDone]);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let cancelled = false;
    const timers: number[] = [];

    const triggerReveal = () => {
      if (revealedRef.current || cancelled) return;
      revealedRef.current = true;
      onRevealRef.current();
    };

    const triggerExit = () => {
      if (doneRef.current || cancelled) return;
      doneRef.current = true;
      window.cancelAnimationFrame(rafId);
      triggerReveal();
      // Give the mounted homepage one frame to paint behind the current frame
      const t1 = window.setTimeout(() => {
        if (cancelled) return;
        setExiting(true);
        const t2 = window.setTimeout(() => {
          if (cancelled) return;
          document.body.style.overflow = prevOverflow;
          onDoneRef.current();
        }, 700);
        timers.push(t2);
      }, 60);
      timers.push(t1);
    };

    skipTriggerRef.current = triggerExit;

    const canvas = canvasRef.current;
    if (!canvas) {
      triggerExit();
      return () => {
        cancelled = true;
        document.body.style.overflow = prevOverflow;
        timers.forEach((id) => window.clearTimeout(id));
      };
    }

    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) {
      triggerExit();
      return () => {
        cancelled = true;
        document.body.style.overflow = prevOverflow;
        timers.forEach((id) => window.clearTimeout(id));
      };
    }

    // Pre-bake lightweight smoke sprites ONCE (zero per-frame gradient allocation)
    const darkSmokeSprite = createRadialSprite(160, [
      [0, 'rgba(12, 16, 14, 0.92)'],
      [0.38, 'rgba(18, 24, 20, 0.56)'],
      [0.7, 'rgba(34, 40, 36, 0.16)'],
      [1, 'rgba(34, 40, 36, 0)'],
    ]);
    const softSmokeSprite = createRadialSprite(160, [
      [0, 'rgba(34, 40, 36, 0.48)'],
      [0.45, 'rgba(84, 88, 82, 0.22)'],
      [0.78, 'rgba(180, 174, 164, 0.06)'],
      [1, 'rgba(247, 243, 235, 0)'],
    ]);
    const lightWispSprite = createRadialSprite(200, [
      [0, 'rgba(244, 239, 230, 0.26)'],
      [0.42, 'rgba(205, 200, 190, 0.11)'],
      [0.75, 'rgba(140, 144, 138, 0.03)'],
      [1, 'rgba(20, 24, 22, 0)'],
    ]);

    const puffs: PuffSpec[] = Array.from({ length: 18 }, (_, i) => ({
      xBase: ((i % 5) - 2) * 44,
      yFrac: (i / 17) * 1.08 - 0.04,
      scale: 0.95 + (i % 4) * 0.38,
      driftX: 16 + (i % 3) * 10,
      driftY: (i % 2 === 0 ? 1 : -1) * (10 + (i % 4) * 5),
      alpha: i % 2 === 0 ? 0.52 : 0.36,
      phase: i * 0.92,
      sprite: i % 2 === 0 ? 'dark' : 'soft',
    }));

    let viewW = window.innerWidth;
    let viewH = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    let inkGradient: CanvasGradient | null = null;
    let mistGradient: CanvasGradient | null = null;
    let textCanvas: HTMLCanvasElement | null = null;
    let fontReady = false;

    const paintInitialCanvas = () => {
      ctx.fillStyle = '#F7F3EB';
      ctx.fillRect(0, 0, viewW, viewH);
    };

    const bakeTextLayer = () => {
      const off = document.createElement('canvas');
      off.width = Math.round(viewW * dpr);
      off.height = Math.round(viewH * dpr);
      const t = off.getContext('2d');
      if (!t) return null;

      t.setTransform(dpr, 0, 0, dpr, 0, 0);
      t.textAlign = 'center';
      t.textBaseline = 'middle';

      const fontSize = Math.max(36, Math.min(118, Math.floor(viewW * 0.095)));
      const centerX = viewW / 2;
      const centerY = viewH / 2 - fontSize * 0.08;

      // Subtle soft halo baked once (never re-blurred during animation)
      t.font = `800 ${fontSize}px "Syne", "Plus Jakarta Sans", sans-serif`;
      t.fillStyle = 'rgba(0, 0, 0, 0.36)';
      t.fillText('CampusRelay', centerX, centerY + 4);

      t.fillStyle = '#FAF6EF';
      t.fillText('CampusRelay', centerX, centerY);

      // Refined monogram at top-left matching the video composition
      t.textAlign = 'left';
      t.textBaseline = 'top';
      t.font = '800 18px "Syne", "Plus Jakarta Sans", sans-serif';
      t.fillStyle = 'rgba(247, 243, 235, 0.9)';
      t.fillText('CR', viewW < 640 ? 22 : 40, viewW < 640 ? 20 : 34);

      return off;
    };

    const rebuildSizeResources = () => {
      viewW = window.innerWidth;
      viewH = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(viewW * dpr);
      canvas.height = Math.round(viewH * dpr);
      canvas.style.width = `${viewW}px`;
      canvas.style.height = `${viewH}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      inkGradient = ctx.createLinearGradient(0, 0, viewW, viewH);
      inkGradient.addColorStop(0, '#0B0E0C');
      inkGradient.addColorStop(0.5, '#131A16');
      inkGradient.addColorStop(1, '#1B251F');

      mistGradient = ctx.createLinearGradient(0, 0, viewW, viewH * 0.5);
      mistGradient.addColorStop(0, 'rgba(24, 29, 26, 0.42)');
      mistGradient.addColorStop(0.65, 'rgba(56, 62, 58, 0.2)');
      mistGradient.addColorStop(1, 'rgba(120, 118, 112, 0.05)');

      if (fontReady) {
        textCanvas = bakeTextLayer();
      }
      paintInitialCanvas();
    };

    rebuildSizeResources();
    window.addEventListener('resize', rebuildSizeResources);

    const waveSamples = 26;
    const waveX = new Float32Array(waveSamples + 1);
    const waveY = new Float32Array(waveSamples + 1);

    const traceSmoothWave = (
      progress: number,
      timeSec: number,
      seed: number,
      ampScale: number
    ) => {
      for (let i = 0; i <= waveSamples; i++) {
        const yNorm = i / waveSamples;
        const w1 = Math.sin(yNorm * Math.PI * 2.2 + timeSec * 0.95 + seed) * 0.052;
        const w2 = Math.sin(yNorm * Math.PI * 4.8 - timeSec * 0.72 + seed * 1.6) * 0.025;
        const w3 = Math.cos(yNorm * Math.PI * 8.4 + timeSec * 1.35 + seed * 0.8) * 0.011;
        const bulge = Math.sin(yNorm * Math.PI) * 0.042;
        waveX[i] = (progress + (w1 + w2 + w3) * ampScale + bulge) * viewW;
        waveY[i] = yNorm * viewH;
      }

      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(waveX[0], waveY[0]);
      for (let i = 1; i < waveSamples; i++) {
        const midX = (waveX[i] + waveX[i + 1]) * 0.5;
        const midY = (waveY[i] + waveY[i + 1]) * 0.5;
        ctx.quadraticCurveTo(waveX[i], waveY[i], midX, midY);
      }
      ctx.lineTo(waveX[waveSamples], viewH);
      ctx.lineTo(0, viewH);
      ctx.closePath();
    };

    const easeInOutSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2;
    const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

    const startPlayback = () => {
      if (cancelled) return;
      fontReady = true;
      textCanvas = bakeTextLayer();

      if (prefersReduced) {
        if (inkGradient) {
          ctx.fillStyle = inkGradient;
          ctx.fillRect(0, 0, viewW, viewH);
        }
        if (textCanvas) {
          ctx.drawImage(textCanvas, 0, 0, viewW, viewH);
        }
        const t = window.setTimeout(() => triggerExit(), 1800);
        timers.push(t);
        return;
      }

      const startDelayMs = 300;
      const sweepDurationMs = 3450; // Deliberate, graceful organic ink sweep
      const holdDurationMs = 1300;  // Serene hold so the full title card breathes
      const totalMs = startDelayMs + sweepDurationMs + holdDurationMs;
      const fontSize = Math.max(36, Math.min(118, Math.floor(viewW * 0.095)));
      const subFontSize = Math.max(11, Math.min(14, Math.floor(viewW * 0.015)));

      let originTime = 0;

      const frame = (now: number) => {
        if (cancelled) return;
        if (originTime === 0) originTime = now;

        const elapsed = Math.min(totalMs, now - originTime);
        const timeSec = elapsed / 1000;

        // 1. Clean solid ivory backdrop
        ctx.fillStyle = '#F7F3EB';
        ctx.fillRect(0, 0, viewW, viewH);

        const activeElapsed = Math.max(0, elapsed - startDelayMs);
        const rawSweep = Math.min(1, activeElapsed / sweepDurationMs);
        const inkProg = -0.14 + easeInOutSine(rawSweep) * 1.32;
        const mistProg = -0.09 + easeOutCubic(Math.min(1, activeElapsed / (sweepDurationMs * 1.05))) * 1.32;

        // 2. Soft silver-ash leading smoke veil
        if (rawSweep > 0 && mistGradient) {
          traceSmoothWave(mistProg, timeSec, 2.3, 1.15);
          ctx.fillStyle = mistGradient;
          ctx.fill();
        }

        // 3. Pre-baked billowing smoke puffs trailing & hugging the wave frontier
        if (rawSweep > 0 && rawSweep < 0.995) {
          const edgeBaseX = (inkProg + 0.01) * viewW;
          const puffBaseSize = viewW < 640 ? 185 : 295;
          for (let i = 0; i < puffs.length; i++) {
            const p = puffs[i];
            const px =
              edgeBaseX +
              p.xBase +
              Math.sin(timeSec * 0.85 + p.phase) * p.driftX;
            const py =
              p.yFrac * viewH +
              Math.cos(timeSec * 0.65 + p.phase) * p.driftY;
            const sz = puffBaseSize * p.scale;
            ctx.globalAlpha = p.alpha * Math.min(1, rawSweep * 3.5);
            ctx.drawImage(
              p.sprite === 'dark' ? darkSmokeSprite : softSmokeSprite,
              px - sz * 0.5,
              py - sz * 0.5,
              sz,
              sz
            );
          }
          ctx.globalAlpha = 1;
        }

        // 4. Primary velvety liquid-ink body sweeping across from left to right
        if (rawSweep > 0 && inkGradient) {
          ctx.save();
          if (rawSweep >= 0.995) {
            // Once sweep fills viewport, fill directly with zero clipping cost
            ctx.fillStyle = inkGradient;
            ctx.fillRect(0, 0, viewW, viewH);
          } else {
            traceSmoothWave(inkProg, timeSec, 0, 1);
            ctx.fillStyle = inkGradient;
            ctx.fill();
            ctx.clip();
          }

          // Subtle internal drifting light smoke wisps inside the ink mass
          for (let k = 0; k < 4; k++) {
            const wx = viewW * (0.25 + k * 0.2) + Math.sin(timeSec * 0.45 + k * 1.5) * 38;
            const wy = viewH * (0.3 + (k % 2) * 0.35) + Math.cos(timeSec * 0.4 + k * 2.1) * 28;
            const wr = viewW < 640 ? 340 : 620;
            ctx.globalAlpha = 0.55;
            ctx.drawImage(lightWispSprite, wx - wr * 0.5, wy - wr * 0.5, wr, wr);
          }
          ctx.globalAlpha = 1;

          // 5. Crisp pre-baked "CampusRelay" title revealed inside the ink silhouette
          if (textCanvas) {
            const settleLift = (1 - easeOutCubic(Math.min(1, activeElapsed / 2200))) * 12;
            ctx.drawImage(textCanvas, 0, settleLift, viewW, viewH);
          }

          // 6. Delicate hairline rule + tagline emerging gently after the title reveals
          if (activeElapsed > 1650) {
            const subT = easeOutCubic(Math.min(1, (activeElapsed - 1650) / 1000));
            const centerX = viewW / 2;
            const centerY = viewH / 2 - fontSize * 0.08;
            const ruleW = Math.min(viewW * 0.28, 210) * subT;

            ctx.globalAlpha = subT * 0.58;
            ctx.fillStyle = '#C9B99F';
            ctx.fillRect(centerX - ruleW / 2, centerY + fontSize * 0.62, ruleW, 1.5);

            ctx.globalAlpha = subT * 0.88;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.font = `500 ${subFontSize}px "Plus Jakarta Sans", sans-serif`;
            ctx.fillStyle = '#E8DFD1';
            ctx.fillText(
              'STUDENT-TO-STUDENT CAMPUS EXCHANGE',
              centerX,
              centerY + fontSize * 0.9
            );
            ctx.globalAlpha = 1;
          }

          ctx.restore();
        }

        // Start mounting main app right as the full title finishes settling (zero flash!)
        if (elapsed >= startDelayMs + sweepDurationMs + 300) {
          triggerReveal();
        }

        if (elapsed >= totalMs) {
          triggerExit();
          return;
        }

        rafId = window.requestAnimationFrame(frame);
      };

      rafId = window.requestAnimationFrame(frame);
    };

    // Wait cleanly for Syne font with solid alabaster already painted (zero flash)
    let started = false;
    const kickOff = () => {
      if (started || cancelled) return;
      started = true;
      startPlayback();
    };

    if (document.fonts && typeof document.fonts.load === 'function') {
      void Promise.race([
        document.fonts.load('800 72px "Syne"'),
        new Promise((resolve) => window.setTimeout(resolve, 900)),
      ]).then(kickOff);
    } else {
      kickOff();
    }

    return () => {
      cancelled = true;
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('resize', rebuildSizeResources);
      window.cancelAnimationFrame(rafId);
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  return (
    <div
      role="presentation"
      aria-label="CampusRelay intro animation"
      onClick={() => skipTriggerRef.current?.()}
      className={`fixed inset-0 z-[100] cursor-pointer select-none bg-[#F7F3EB] transition-opacity duration-[700ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
        exiting ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}
