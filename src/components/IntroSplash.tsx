import { useEffect, useRef, useState } from 'react';

interface IntroSplashProps {
  onDone: () => void;
}

interface SmokePuff {
  xFrac: number;
  yFrac: number;
  r: number;
  driftX: number;
  driftY: number;
  alpha: number;
  phase: number;
}

/**
 * Full-screen organic liquid-ink & smoke reveal introducing "CampusRelay",
 * inspired by a sweeping monochrome ink-cloud title card opening into the app.
 */
export function IntroSplash({ onDone }: IntroSplashProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const doneCalledRef = useRef(false);
  const [phase, setPhase] = useState<'active' | 'exiting' | 'gone'>('active');
  const [showSkip, setShowSkip] = useState(false);

  const finish = () => {
    if (doneCalledRef.current) return;
    doneCalledRef.current = true;
    setPhase('exiting');
    window.setTimeout(() => {
      setPhase('gone');
      onDone();
    }, 680);
  };

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const skipTimer = window.setTimeout(() => setShowSkip(true), 600);

    if (prefersReduced) {
      const quickTimer = window.setTimeout(() => finish(), 1200);
      return () => {
        document.body.style.overflow = prevOverflow;
        window.clearTimeout(skipTimer);
        window.clearTimeout(quickTimer);
      };
    }

    const canvas = canvasRef.current;
    if (!canvas) {
      document.body.style.overflow = prevOverflow;
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      document.body.style.overflow = prevOverflow;
      return;
    }

    let rafId = 0;
    let cancelled = false;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    // Organic smoke plumes that billow ahead of & behind the dark ink wave
    const puffs: SmokePuff[] = Array.from({ length: 34 }, (_, i) => ({
      xFrac: (i % 7) * 0.14 - 0.12 + Math.sin(i * 1.9) * 0.06,
      yFrac: (i / 34) * 1.15 - 0.08 + Math.cos(i * 2.7) * 0.05,
      r: 85 + (i % 5) * 42 + Math.sin(i * 3.1) * 28,
      driftX: 16 + (i % 4) * 9,
      driftY: Math.sin(i * 1.7) * 26,
      alpha: 0.08 + (i % 4) * 0.045,
      phase: i * 0.85,
    }));

    const buildWaveEdgeX = (
      yNorm: number,
      baseProgress: number,
      width: number,
      timeSec: number,
      seed: number
    ) => {
      // Smooth billowing liquid-ink contour with layered low & mid frequencies
      const wave1 = Math.sin(yNorm * Math.PI * 2.3 + timeSec * 1.35 + seed) * 0.058;
      const wave2 = Math.sin(yNorm * Math.PI * 5.2 - timeSec * 1.05 + seed * 1.7) * 0.029;
      const wave3 = Math.cos(yNorm * Math.PI * 9.5 + timeSec * 1.9 + seed * 0.8) * 0.014;
      const wave4 = Math.sin(yNorm * Math.PI * 16.0 - timeSec * 2.3 + seed * 2.4) * 0.007;
      // Gentle center bulge so the ink flows naturally like poured smoke
      const arch = Math.sin(yNorm * Math.PI) * 0.045;
      const edgeFrac = baseProgress + wave1 + wave2 + wave3 + wave4 + arch;
      return edgeFrac * width;
    };

    const startAnimation = () => {
      const startTime = performance.now();
      const totalDuration = 3550; // ~2.55s organic sweep + ~1.0s settle hold

      const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
      const easeInOutQuart = (t: number) =>
        t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;

      const render = (now: number) => {
        if (cancelled) return;
        const elapsed = now - startTime;
        const timeSec = elapsed / 1000;
        const w = window.innerWidth;
        const h = window.innerHeight;

        // 1. Crisp luminous alabaster canvas (mirrors the clean bright start of the video)
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = '#F7F3EB';
        ctx.fillRect(0, 0, w, h);

        // Compute sweeping progress of the dark ink/smoke body across the viewport
        const rawSweep = Math.min(1, Math.max(0, elapsed / 2450));
        const inkProgress = -0.1 + easeInOutQuart(rawSweep) * 1.24;
        const mistProgress = -0.05 + easeOutCubic(Math.min(1, elapsed / 2850)) * 1.26;
        const steps = 42;

        // 2. Leading translucent silver-ash smoke veil ahead of the solid ink edge
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(0, 0);
        for (let i = 0; i <= steps; i++) {
          const yNorm = i / steps;
          const x = buildWaveEdgeX(yNorm, mistProgress, w, timeSec, 2.2);
          ctx.lineTo(x, yNorm * h);
        }
        ctx.lineTo(0, h);
        ctx.closePath();
        const mistGrad = ctx.createLinearGradient(0, 0, w, h * 0.65);
        mistGrad.addColorStop(0, 'rgba(30, 34, 32, 0.42)');
        mistGrad.addColorStop(0.65, 'rgba(62, 66, 63, 0.22)');
        mistGrad.addColorStop(1, 'rgba(130, 128, 122, 0.08)');
        ctx.fillStyle = mistGrad;
        ctx.fill();
        ctx.restore();

        // 3. Soft billowing gray/charcoal smoke puffs drifting along the frontier
        puffs.forEach((p, idx) => {
          const waveAnchor = Math.min(1, Math.max(0, rawSweep * 1.15 - idx * 0.012));
          const px =
            waveAnchor * w * 1.06 +
            Math.sin(timeSec * 1.15 + p.phase) * p.driftX -
            (idx % 3) * 45;
          const py = p.yFrac * h + Math.cos(timeSec * 0.9 + p.phase) * p.driftY;
          const radius = p.r * (0.72 + Math.min(0.65, rawSweep * 0.72)) * (w < 640 ? 0.68 : 1);

          const grad = ctx.createRadialGradient(px, py, radius * 0.1, px, py, radius);
          grad.addColorStop(0, `rgba(18, 22, 20, ${p.alpha})`);
          grad.addColorStop(0.55, `rgba(42, 46, 44, ${p.alpha * 0.55})`);
          grad.addColorStop(1, 'rgba(247, 243, 235, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(px, py, radius, 0, Math.PI * 2);
          ctx.fill();
        });

        // 4. Primary rich liquid-ink silhouette sweeping from left -> right
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(0, 0);
        for (let i = 0; i <= steps; i++) {
          const yNorm = i / steps;
          const x = buildWaveEdgeX(yNorm, inkProgress, w, timeSec, 0.0);
          ctx.lineTo(x, yNorm * h);
        }
        ctx.lineTo(0, h);
        ctx.closePath();

        // Rich velvety obsidian-espresso-moss gradient (not flat dead black)
        const inkGrad = ctx.createLinearGradient(0, 0, w, h);
        inkGrad.addColorStop(0, '#0C0F0D');
        inkGrad.addColorStop(0.5, '#141B17');
        inkGrad.addColorStop(1, '#1C2620');
        ctx.fillStyle = inkGrad;
        ctx.fill();

        // Clip inside the flowing ink silhouette so white text emerges cleanly as ink passes
        ctx.clip();

        // Internal swirling atmospheric wisps inside the ink mass (depth matching the video)
        for (let k = 0; k < 6; k++) {
          const wx = w * (0.28 + 0.14 * k) + Math.sin(timeSec * 0.8 + k * 1.4) * 55;
          const wy = h * (0.22 + 0.13 * k) + Math.cos(timeSec * 0.7 + k * 2.1) * 45;
          const wr = (w < 640 ? 150 : 280) + k * 35;
          const wisp = ctx.createRadialGradient(wx, wy, 10, wx, wy, wr);
          wisp.addColorStop(0, 'rgba(235, 229, 218, 0.085)');
          wisp.addColorStop(0.5, 'rgba(130, 140, 132, 0.04)');
          wisp.addColorStop(1, 'rgba(12, 15, 13, 0)');
          ctx.fillStyle = wisp;
          ctx.beginPath();
          ctx.arc(wx, wy, wr, 0, Math.PI * 2);
          ctx.fill();
        }

        // Subtle pale smoke curl on the far right just like the final frames of the video
        if (rawSweep > 0.45) {
          const trailAmt = Math.min(1, (rawSweep - 0.45) / 0.55);
          const rx = w * (0.94 - trailAmt * 0.08) + Math.sin(timeSec * 0.9) * 20;
          const ry = h * 0.46 + Math.cos(timeSec * 0.7) * 24;
          const rr = Math.max(w, h) * 0.46;
          const smokeTail = ctx.createRadialGradient(rx, ry, rr * 0.06, rx, ry, rr);
          smokeTail.addColorStop(0, `rgba(247, 243, 235, ${(0.24 * (1 - trailAmt * 0.45)).toFixed(3)})`);
          smokeTail.addColorStop(0.5, `rgba(218, 214, 206, ${(0.1 * (1 - trailAmt * 0.45)).toFixed(3)})`);
          smokeTail.addColorStop(1, 'rgba(20, 24, 22, 0)');
          ctx.fillStyle = smokeTail;
          ctx.beginPath();
          ctx.arc(rx, ry, rr, 0, Math.PI * 2);
          ctx.fill();
        }

        // Subtle brand monogram in top-left corner echoing the video layout
        const monoAlpha = Math.min(1, Math.max(0, (elapsed - 200) / 500));
        ctx.save();
        ctx.globalAlpha = monoAlpha * 0.9;
        ctx.font = '800 18px "Syne", sans-serif';
        ctx.fillStyle = '#F7F3EB';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText('CR', w < 640 ? 22 : 40, w < 640 ? 20 : 34);
        ctx.restore();

        // Main hero title: "CampusRelay" in bold Syne display font
        const textProgress = easeOutCubic(Math.min(1, elapsed / 1700));
        const fontSize = Math.max(36, Math.min(112, Math.floor(w * 0.092)));
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `800 ${fontSize}px "Syne", "Plus Jakarta Sans", sans-serif`;

        const centerX = w / 2;
        const centerY = h / 2 - fontSize * 0.08 + (1 - textProgress) * 18;
        ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
        ctx.shadowBlur = 24;
        ctx.fillStyle = '#FAF6EF';
        ctx.fillText('CampusRelay', centerX, centerY);

        // Delicate tracking underline rule & subtitle once wave passes middle
        if (elapsed > 1150) {
          const subAlpha = easeOutCubic(Math.min(1, (elapsed - 1150) / 700));
          const ruleW = Math.min(w * 0.28, 190) * subAlpha;
          ctx.shadowBlur = 0;
          ctx.globalAlpha = subAlpha * 0.5;
          ctx.fillStyle = '#C9B99F';
          ctx.fillRect(centerX - ruleW / 2, centerY + fontSize * 0.62, ruleW, 1.5);

          ctx.globalAlpha = subAlpha * 0.82;
          const subSize = Math.max(11, Math.min(14, Math.floor(w * 0.015)));
          ctx.font = `500 ${subSize}px "Plus Jakarta Sans", sans-serif`;
          ctx.fillStyle = '#E8DFD1';
          ctx.fillText(
            'STUDENT-TO-STUDENT CAMPUS EXCHANGE',
            centerX,
            centerY + fontSize * 0.88
          );
        }
        ctx.restore();

        // End clip
        ctx.restore();

        if (elapsed >= totalDuration) {
          finish();
          return;
        }
        rafId = window.requestAnimationFrame(render);
      };

      rafId = window.requestAnimationFrame(render);
    };

    // Wait briefly for Syne font so "CampusRelay" never flashes a fallback font
    let started = false;
    const kickOff = () => {
      if (started || cancelled) return;
      started = true;
      startAnimation();
    };

    if (document.fonts && typeof document.fonts.load === 'function') {
      void Promise.race([
        document.fonts.load('800 72px "Syne"'),
        new Promise((resolve) => window.setTimeout(resolve, 650)),
      ]).then(kickOff);
    } else {
      kickOff();
    }

    return () => {
      cancelled = true;
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('resize', resize);
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(skipTimer);
    };
  }, []);

  if (phase === 'gone') return null;

  return (
    <div
      role="presentation"
      aria-label="CampusRelay intro animation"
      className={`fixed inset-0 z-[100] flex items-center justify-center transition-all duration-[680ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
        phase === 'exiting' ? 'pointer-events-none scale-[1.03] opacity-0' : 'opacity-100'
      }`}
    >
      <canvas ref={canvasRef} className="block h-full w-full" />

      {showSkip && phase === 'active' && (
        <button
          type="button"
          onClick={finish}
          className="fixed right-5 bottom-5 rounded-full border border-[#FCF9F4]/30 bg-[#141B17]/75 px-4 py-1.5 text-xs font-medium tracking-wide text-[#FCF9F4]/90 backdrop-blur-sm transition-colors hover:bg-[#FCF9F4] hover:text-[#141B17]"
        >
          Skip
        </button>
      )}
    </div>
  );
}
