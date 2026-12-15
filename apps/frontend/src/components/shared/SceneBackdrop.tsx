'use client';

import { useSyncExternalStore, type CSSProperties } from 'react';
import { wallpaperStore } from '@/lib/appearance';
import { cn } from '@/lib/cn';

/** Small deterministic PRNG so server and client render identical stars and petals. */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const rand = rng(7);
const STARS = Array.from({ length: 70 }, (_, i) => ({
  x: Math.round(rand() * 1600),
  y: Math.round(rand() * 420),
  r: 0.6 + rand() * 1.4,
  twinkle: i % 4 === 0,
  delay: (rand() * 4).toFixed(2),
}));
const PETALS = Array.from({ length: 16 }, () => ({
  left: `${Math.round(rand() * 110)}%`,
  size: 8 + rand() * 9,
  duration: 11 + rand() * 12,
  delay: -rand() * 20,
  drift: `${-10 - rand() * 25}vw`,
  spin: `${360 + Math.round(rand() * 540)}deg`,
}));
const FIREFLIES = Array.from({ length: 18 }, () => ({
  left: `${Math.round(rand() * 100)}%`,
  top: `${45 + Math.round(rand() * 50)}%`,
  duration: 5 + rand() * 6,
  delay: -rand() * 8,
  fx: `${Math.round(rand() * 80 - 40)}px`,
  fy: `${Math.round(rand() * -70)}px`,
}));
/** Five-petal blossoms along the branch: [x, y, scale]. */
const BLOSSOMS: [number, number, number][] = [
  [118, 78, 1.1], [168, 112, 0.9], [214, 70, 1.2], [262, 128, 0.8], [300, 92, 1], [352, 140, 1.15], [396, 108, 0.85],
  [152, 152, 0.75], [238, 164, 1], [330, 178, 0.7], [70, 118, 0.9], [440, 150, 0.95], [190, 44, 0.8], [276, 36, 0.7],
];

/** The illustrated landscape. Every fill is a CSS variable, so theme and scene recolour it without re-rendering. */
function Landscape() {
  return (
    <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 size-full" aria-hidden focusable="false">
      <defs>
        <linearGradient id="scene-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--sky-top)" />
          <stop offset="0.55" stopColor="var(--sky-mid)" />
          <stop offset="1" stopColor="var(--sky-low)" />
        </linearGradient>
        <radialGradient id="scene-orb-glow">
          <stop offset="0" stopColor="var(--orb-glow)" />
          <stop offset="1" stopColor="var(--orb-glow)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="scene-mist" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--mist)" stopOpacity="0" />
          <stop offset="0.6" stopColor="var(--mist)" />
          <stop offset="1" stopColor="var(--mist)" stopOpacity="0" />
        </linearGradient>
        <filter id="scene-soft" x="-20%" y="-50%" width="140%" height="200%">
          <feGaussianBlur stdDeviation="28" />
        </filter>
        <filter id="scene-softer" x="-20%" y="-50%" width="140%" height="200%">
          <feGaussianBlur stdDeviation="10" />
        </filter>
        <g id="scene-flower">
          {[0, 72, 144, 216, 288].map((deg) => (
            <ellipse key={deg} cx="0" cy="-7" rx="5.2" ry="7.5" transform={`rotate(${deg})`} fill="var(--blossom)" />
          ))}
          <circle r="2.6" fill="var(--blossom-core)" />
        </g>
      </defs>

      <rect width="1600" height="900" fill="url(#scene-sky)" />

      {/* Aurora ribbons (night only: transparent by day). */}
      <g filter="url(#scene-soft)">
        <path d="M-50 120 C 300 40, 600 220, 900 110 S 1400 60, 1700 170 L 1700 230 C 1400 140, 1200 220, 900 190 S 300 140, -50 210 Z" fill="var(--aurora)" />
        <path d="M200 260 C 500 180, 800 300, 1100 200 S 1500 220, 1700 260 L 1700 300 C 1400 270, 1100 290, 800 320 S 400 260, 200 300 Z" fill="var(--aurora)" />
      </g>

      {STARS.map((s, i) => (
        <circle
          key={i}
          cx={s.x}
          cy={s.y}
          r={s.r}
          fill="var(--star)"
          className={s.twinkle ? 'scene-motion' : undefined}
          style={s.twinkle ? { animation: `twinkle 3.2s ease-in-out ${s.delay}s infinite` } : undefined}
        />
      ))}

      {/* Sun by day, moon by night. */}
      <circle cx="1210" cy="250" r="240" fill="url(#scene-orb-glow)" />
      <circle cx="1210" cy="250" r="74" fill="var(--orb)" />
      <circle cx="1188" cy="232" r="12" fill="var(--crater)" />
      <circle cx="1232" cy="270" r="8" fill="var(--crater)" />
      <circle cx="1222" cy="222" r="5" fill="var(--crater)" />

      <g filter="url(#scene-softer)" className="scene-motion" style={{ animation: 'drift-cloud 26s ease-in-out infinite alternate' }}>
        <ellipse cx="320" cy="300" rx="190" ry="34" fill="var(--cloud)" />
        <ellipse cx="420" cy="282" rx="120" ry="30" fill="var(--cloud)" />
        <ellipse cx="1000" cy="360" rx="230" ry="30" fill="var(--cloud)" />
        <ellipse cx="1440" cy="410" rx="170" ry="26" fill="var(--cloud)" />
      </g>

      {/* Far peak with a snow cap. */}
      <path d="M-40 640 L 260 520 L 470 330 Q 520 290 570 330 L 760 480 L 980 560 L 1180 500 L 1400 560 L 1640 520 L 1640 900 L -40 900 Z" fill="var(--mtn-1)" />
      <path d="M470 330 Q 520 290 570 330 L 612 364 L 588 372 L 560 352 L 536 378 L 510 356 L 482 382 L 452 368 L 430 372 Z" fill="var(--snow)" opacity="0.9" />

      <path d="M-40 690 C 160 600, 320 640, 470 600 S 760 520, 960 590 S 1300 560, 1640 610 L 1640 900 L -40 900 Z" fill="var(--mtn-2)" />
      <rect y="560" width="1600" height="200" fill="url(#scene-mist)" />

      {/* Near hills with a shrine gate. */}
      <path d="M-40 760 C 180 690, 380 720, 560 700 S 900 650, 1120 690 S 1300 640, 1640 700 L 1640 900 L -40 900 Z" fill="var(--mtn-3)" />
      <g transform="translate(1238 612)" fill="var(--torii)">
        <rect x="-46" y="0" width="92" height="7" rx="2" />
        <path d="M-58 -10 Q 0 -18 58 -10 L 54 -2 Q 0 -9 -54 -2 Z" />
        <rect x="-34" y="7" width="6" height="60" />
        <rect x="28" y="7" width="6" height="60" />
        <rect x="-36" y="18" width="72" height="5" />
      </g>
      <path d="M-40 830 C 220 780, 420 800, 640 790 S 1000 760, 1240 790 S 1460 770, 1640 800 L 1640 900 L -40 900 Z" fill="var(--mtn-4)" />

      {/* Cherry branch reaching in from the top-left. */}
      <g>
        <path d="M-30 40 C 80 70, 160 90, 230 96 S 380 120, 470 150" fill="none" stroke="var(--branch)" strokeWidth="9" strokeLinecap="round" />
        <path d="M150 88 C 170 120, 190 150, 236 166" fill="none" stroke="var(--branch)" strokeWidth="5" strokeLinecap="round" />
        <path d="M300 108 C 316 140, 330 160, 340 182" fill="none" stroke="var(--branch)" strokeWidth="4" strokeLinecap="round" />
        <path d="M200 92 C 210 70, 230 54, 276 36" fill="none" stroke="var(--branch)" strokeWidth="4" strokeLinecap="round" />
        {BLOSSOMS.map(([x, y, s], i) => (
          <use key={i} href="#scene-flower" transform={`translate(${x} ${y}) scale(${s}) rotate(${i * 23})`} />
        ))}
      </g>
    </svg>
  );
}

/**
 * Fixed full-viewport scenery behind the app. Shows the person's own wallpaper instead when they set one
 * (Profile → Appearance). Purely decorative: hidden from assistive tech and in forced-colours mode.
 */
export function SceneBackdrop({ className }: { className?: string }) {
  const wallpaper = useSyncExternalStore(wallpaperStore.subscribe, wallpaperStore.get, wallpaperStore.getServer);
  return (
    <div aria-hidden className={cn('scene-backdrop pointer-events-none fixed inset-0 -z-10 overflow-hidden', className)}>
      {wallpaper ? (
        // eslint-disable-next-line @next/next/no-img-element -- local data URL, nothing for next/image to optimise
        <img src={wallpaper} alt="" className="absolute inset-0 size-full object-cover" />
      ) : (
        <>
          <Landscape />
          <div className="scene-motion absolute inset-0">
            {PETALS.map((p, i) => (
              <span
                key={i}
                className="absolute -top-8 block rounded-[100%_0_100%_0] bg-[var(--petal)]"
                style={
                  {
                    left: p.left,
                    width: p.size,
                    height: p.size * 0.7,
                    animation: `petal-fall ${p.duration}s linear ${p.delay}s infinite`,
                    '--drift': p.drift,
                    '--spin': p.spin,
                  } as CSSProperties
                }
              />
            ))}
            {FIREFLIES.map((f, i) => (
              <span
                key={i}
                className="absolute block size-1.5 rounded-full bg-[var(--firefly)] shadow-[0_0_12px_3px_var(--firefly)]"
                style={
                  {
                    left: f.left,
                    top: f.top,
                    animation: `firefly ${f.duration}s ease-in-out ${f.delay}s infinite`,
                    '--fx': f.fx,
                    '--fy': f.fy,
                  } as CSSProperties
                }
              />
            ))}
          </div>
        </>
      )}
      <div className="absolute inset-0 bg-[var(--veil)]" />
    </div>
  );
}
