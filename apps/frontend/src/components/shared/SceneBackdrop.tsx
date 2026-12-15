'use client';

import { useSyncExternalStore, type CSSProperties } from 'react';
import { wallpaperStore } from '@/lib/appearance';
import { cn } from '@/lib/cn';

/** Small deterministic PRNG so server and client render identical stars, ash and embers. */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const rand = rng(13);
const STARS = Array.from({ length: 60 }, (_, i) => ({
  x: Math.round(rand() * 1600),
  y: Math.round(rand() * 380),
  r: 0.5 + rand() * 1.2,
  twinkle: i % 4 === 0,
  delay: (rand() * 4).toFixed(2),
}));
const ASH = Array.from({ length: 22 }, () => ({
  left: `${Math.round(rand() * 110)}%`,
  size: 3 + rand() * 5,
  duration: 12 + rand() * 14,
  delay: -rand() * 24,
  drift: `${-8 - rand() * 22}vw`,
  spin: `${180 + Math.round(rand() * 540)}deg`,
}));
const EMBERS = Array.from({ length: 26 }, () => ({
  left: `${Math.round(rand() * 100)}%`,
  size: 2 + rand() * 3.5,
  duration: 7 + rand() * 9,
  delay: -rand() * 14,
  fx: `${Math.round(rand() * 160 - 80)}px`,
}));
/** Swords planted in the foreground ridge: [x, baseY, angle, length]. */
const SWORDS: [number, number, number, number][] = [
  [180, 836, -8, 120], [300, 826, 6, 96], [520, 812, -14, 132], [760, 806, 10, 104], [1010, 800, -5, 140], [1340, 806, 12, 110], [1480, 816, -9, 92],
];
/** Spider lilies on the dead branch: [x, y, scale]. */
const LILIES: [number, number, number][] = [
  [150, 96, 1.1], [262, 118, 0.9], [356, 150, 1.05], [208, 168, 0.8], [432, 168, 0.85], [96, 60, 0.75],
];

function SpiderLily() {
  return (
    <g>
      {[0, 60, 120, 180, 240, 300].map((deg) => (
        <path key={`p${deg}`} d="M0 0 C 4 -6, 3 -14, -2 -20 C 1 -13, 0 -6, 0 0 Z" transform={`rotate(${deg})`} fill="var(--blossom)" />
      ))}
      {[30, 90, 150, 210, 270, 330].map((deg) => (
        <g key={`s${deg}`} transform={`rotate(${deg})`}>
          <path d="M0 0 C 6 -10, 4 -22, -3 -30" fill="none" stroke="var(--blossom)" strokeWidth="0.9" />
          <circle cx="-3" cy="-30" r="1.3" fill="var(--blossom-core)" />
        </g>
      ))}
    </g>
  );
}

/** The illustrated battlefield. Every fill is a CSS variable, so theme and scene recolour it without re-rendering. */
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
        <radialGradient id="scene-orb-shade" cx="0.35" cy="0.35" r="0.75">
          <stop offset="0" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.45" />
        </radialGradient>
        <linearGradient id="scene-mist" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--mist)" stopOpacity="0" />
          <stop offset="0.6" stopColor="var(--mist)" />
          <stop offset="1" stopColor="var(--mist)" stopOpacity="0" />
        </linearGradient>
        <filter id="scene-soft" x="-20%" y="-50%" width="140%" height="200%">
          <feGaussianBlur stdDeviation="26" />
        </filter>
        <filter id="scene-softer" x="-20%" y="-50%" width="140%" height="200%">
          <feGaussianBlur stdDeviation="9" />
        </filter>
      </defs>

      <rect width="1600" height="900" fill="url(#scene-sky)" />

      {/* Blood-mist ribbons. */}
      <g filter="url(#scene-soft)">
        <path d="M-50 140 C 300 60, 600 240, 900 130 S 1400 80, 1700 190 L 1700 250 C 1400 160, 1200 240, 900 210 S 300 160, -50 230 Z" fill="var(--aurora)" />
        <path d="M200 300 C 500 220, 800 340, 1100 240 S 1500 260, 1700 300 L 1700 340 C 1400 310, 1100 330, 800 360 S 400 300, 200 340 Z" fill="var(--aurora)" />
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

      {/* Blood moon. */}
      <circle cx="1180" cy="270" r="300" fill="url(#scene-orb-glow)" className="scene-motion" style={{ animation: 'pulse-glow 6s ease-in-out infinite' }} />
      <circle cx="1180" cy="270" r="118" fill="var(--orb)" />
      <circle cx="1180" cy="270" r="118" fill="url(#scene-orb-shade)" />
      <circle cx="1146" cy="236" r="18" fill="var(--crater)" />
      <circle cx="1214" cy="300" r="12" fill="var(--crater)" />
      <circle cx="1206" cy="226" r="8" fill="var(--crater)" />
      <circle cx="1150" cy="318" r="9" fill="var(--crater)" />

      {/* Smoke drifting across the moon. */}
      <g filter="url(#scene-softer)" className="scene-motion" style={{ animation: 'drift-cloud 22s ease-in-out infinite alternate' }}>
        <ellipse cx="1120" cy="300" rx="260" ry="18" fill="var(--cloud)" />
        <ellipse cx="1260" cy="250" rx="180" ry="12" fill="var(--cloud)" />
        <ellipse cx="360" cy="320" rx="240" ry="30" fill="var(--cloud)" />
        <ellipse cx="760" cy="380" rx="260" ry="26" fill="var(--cloud)" />
      </g>

      {/* Sword slashes torn across the sky. */}
      <g className="scene-motion" fill="none" strokeLinecap="round">
        <path d="M120 520 Q 700 160 1520 60" stroke="var(--slash)" strokeWidth="5" pathLength={1} strokeDasharray="1" style={{ animation: 'slash-in 900ms cubic-bezier(.2,.9,.2,1) 200ms both' }} />
        <path d="M60 600 Q 640 300 1380 150" stroke="var(--slash)" strokeWidth="2" pathLength={1} strokeDasharray="1" opacity="0.7" style={{ animation: 'slash-in 900ms cubic-bezier(.2,.9,.2,1) 380ms both' }} />
        <path d="M1560 420 Q 1100 360 640 470" stroke="var(--slash)" strokeWidth="3" pathLength={1} strokeDasharray="1" opacity="0.6" style={{ animation: 'slash-in 800ms cubic-bezier(.2,.9,.2,1) 560ms both' }} />
      </g>

      {/* Jagged ridges with a blood-stained peak. */}
      <path d="M-40 640 L 140 560 L 230 590 L 380 440 L 470 470 L 560 320 L 640 420 L 720 400 L 860 520 L 980 480 L 1100 560 L 1240 500 L 1380 560 L 1500 520 L 1640 560 L 1640 900 L -40 900 Z" fill="var(--mtn-1)" />
      <path d="M560 320 L 640 420 L 612 408 L 596 432 L 578 404 L 552 440 L 534 402 L 500 418 Z" fill="var(--snow)" opacity="0.9" />
      <path d="M-40 700 L 120 640 L 260 670 L 420 600 L 560 640 L 700 580 L 860 630 L 1000 590 L 1160 640 L 1320 600 L 1480 650 L 1640 620 L 1640 900 L -40 900 Z" fill="var(--mtn-2)" />
      <rect y="560" width="1600" height="200" fill="url(#scene-mist)" />

      {/* Near hills with a broken shrine gate. */}
      <path d="M-40 770 C 180 700, 380 730, 560 712 S 900 660, 1120 700 S 1300 650, 1640 708 L 1640 900 L -40 900 Z" fill="var(--mtn-3)" />
      <g transform="translate(1238 628) rotate(-6)" fill="var(--torii)">
        <path d="M-58 -10 L 22 -16 L 30 -8 L -54 -2 Z" />
        <path d="M34 -14 L 58 -11 L 50 -3 L 40 -6 Z" />
        <rect x="-46" y="0" width="58" height="7" />
        <rect x="-34" y="7" width="6" height="62" />
        <path d="M28 30 L 34 30 L 34 69 L 28 69 Z" />
        <path d="M28 30 L 31 22 L 34 30 Z" />
      </g>

      {/* Foreground ridge, a battlefield of planted swords. */}
      <path d="M-40 840 C 220 790, 420 810, 640 798 S 1000 770, 1240 798 S 1460 780, 1640 810 L 1640 900 L -40 900 Z" fill="var(--mtn-4)" />
      {SWORDS.map(([x, y, angle, length], i) => (
        <g key={i} transform={`translate(${x} ${y}) rotate(${angle})`} fill="var(--mtn-4)">
          <path d={`M-2.5 0 L -2.5 ${-length} L 0 ${-length - 10} L 2.5 ${-length} L 2.5 0 Z`} />
          <rect x="-9" y={-length - 12} width="18" height="4" />
          <rect x="-2.5" y={-length - 34} width="5" height="22" />
        </g>
      ))}

      {/* Blood spatter in the corners. */}
      <g fill="var(--blood)" opacity="0.85">
        <circle cx="1560" cy="120" r="26" />
        <circle cx="1522" cy="160" r="9" />
        <circle cx="1590" cy="182" r="6" />
        <circle cx="1500" cy="96" r="5" />
        <path d="M1560 140 Q 1556 220 1562 290 Q 1566 300 1570 290 Q 1572 220 1566 140 Z" />
        <circle cx="40" cy="880" r="34" />
        <circle cx="96" cy="846" r="10" />
        <circle cx="18" cy="820" r="7" />
      </g>

      {/* Dead branch with red spider lilies. */}
      <g>
        <path d="M-30 40 C 80 60, 150 86, 230 98 S 380 130, 480 170" fill="none" stroke="var(--branch)" strokeWidth="8" strokeLinecap="round" />
        <path d="M150 88 C 170 120, 186 150, 214 168" fill="none" stroke="var(--branch)" strokeWidth="4" strokeLinecap="round" />
        <path d="M320 126 C 336 150, 350 170, 360 196" fill="none" stroke="var(--branch)" strokeWidth="3" strokeLinecap="round" />
        <path d="M60 52 C 70 34, 84 22, 110 10" fill="none" stroke="var(--branch)" strokeWidth="3" strokeLinecap="round" />
        {LILIES.map(([x, y, s], i) => (
          <g key={i} transform={`translate(${x} ${y}) scale(${s}) rotate(${i * 37})`}>
            <SpiderLily />
          </g>
        ))}
      </g>
    </svg>
  );
}

/**
 * Fixed full-viewport battlefield behind the app. Shows the person's own wallpaper instead when they set one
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
            {ASH.map((p, i) => (
              <span
                key={i}
                className="absolute -top-8 block rotate-12 bg-[var(--petal)]"
                style={
                  {
                    left: p.left,
                    width: p.size,
                    height: p.size * 0.6,
                    animation: `petal-fall ${p.duration}s linear ${p.delay}s infinite`,
                    '--drift': p.drift,
                    '--spin': p.spin,
                  } as CSSProperties
                }
              />
            ))}
            {EMBERS.map((f, i) => (
              <span
                key={i}
                className="absolute bottom-0 block rounded-full bg-[var(--firefly)] shadow-[0_0_10px_2px_var(--firefly)]"
                style={
                  {
                    left: f.left,
                    width: f.size,
                    height: f.size,
                    animation: `ember-rise ${f.duration}s ease-out ${f.delay}s infinite`,
                    '--fx': f.fx,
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
