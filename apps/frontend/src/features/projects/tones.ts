import type { AccentColor } from '@vellum/shared';

/** Static class names per accent tone (Tailwind needs literal class strings). */
export const TONE: Record<AccentColor, { bg: string; text: string; border: string; soft: string; ring: string; label: string }> = {
  sakura: { bg: 'bg-tone-sakura', text: 'text-tone-sakura', border: 'border-tone-sakura', soft: 'bg-tone-sakura/12', ring: 'ring-tone-sakura', label: 'Sakura' },
  ocean: { bg: 'bg-tone-ocean', text: 'text-tone-ocean', border: 'border-tone-ocean', soft: 'bg-tone-ocean/12', ring: 'ring-tone-ocean', label: 'Ocean' },
  forest: { bg: 'bg-tone-forest', text: 'text-tone-forest', border: 'border-tone-forest', soft: 'bg-tone-forest/12', ring: 'ring-tone-forest', label: 'Forest' },
  sunset: { bg: 'bg-tone-sunset', text: 'text-tone-sunset', border: 'border-tone-sunset', soft: 'bg-tone-sunset/12', ring: 'ring-tone-sunset', label: 'Sunset' },
  violet: { bg: 'bg-tone-violet', text: 'text-tone-violet', border: 'border-tone-violet', soft: 'bg-tone-violet/12', ring: 'ring-tone-violet', label: 'Violet' },
  gold: { bg: 'bg-tone-gold', text: 'text-tone-gold', border: 'border-tone-gold', soft: 'bg-tone-gold/12', ring: 'ring-tone-gold', label: 'Gold' },
  crimson: { bg: 'bg-tone-crimson', text: 'text-tone-crimson', border: 'border-tone-crimson', soft: 'bg-tone-crimson/12', ring: 'ring-tone-crimson', label: 'Crimson' },
  slate: { bg: 'bg-tone-slate', text: 'text-tone-slate', border: 'border-tone-slate', soft: 'bg-tone-slate/12', ring: 'ring-tone-slate', label: 'Slate' },
};

/** CSS custom property for a tone, for SVG strokes and gradients. */
export const toneVar = (tone: AccentColor) => `var(--tone-${tone})`;
