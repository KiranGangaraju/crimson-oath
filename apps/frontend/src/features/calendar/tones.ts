import type { AccentColor } from '@vellum/shared';

/**
 * Event tone classes. Written out in full so Tailwind sees every class (no string building).
 * `chip` is the soft tinted fill, `bar` the solid left bar, `text` the readable label colour.
 */
export const TONES: Record<AccentColor, { bar: string; chip: string; text: string; ring: string; dot: string }> = {
  sakura: { bar: 'bg-tone-sakura', chip: 'bg-tone-sakura/12 hover:bg-tone-sakura/20', text: 'text-tone-sakura', ring: 'ring-tone-sakura', dot: 'bg-tone-sakura' },
  ocean: { bar: 'bg-tone-ocean', chip: 'bg-tone-ocean/12 hover:bg-tone-ocean/20', text: 'text-tone-ocean', ring: 'ring-tone-ocean', dot: 'bg-tone-ocean' },
  forest: { bar: 'bg-tone-forest', chip: 'bg-tone-forest/12 hover:bg-tone-forest/20', text: 'text-tone-forest', ring: 'ring-tone-forest', dot: 'bg-tone-forest' },
  sunset: { bar: 'bg-tone-sunset', chip: 'bg-tone-sunset/12 hover:bg-tone-sunset/20', text: 'text-tone-sunset', ring: 'ring-tone-sunset', dot: 'bg-tone-sunset' },
  violet: { bar: 'bg-tone-violet', chip: 'bg-tone-violet/12 hover:bg-tone-violet/20', text: 'text-tone-violet', ring: 'ring-tone-violet', dot: 'bg-tone-violet' },
  gold: { bar: 'bg-tone-gold', chip: 'bg-tone-gold/12 hover:bg-tone-gold/20', text: 'text-tone-gold', ring: 'ring-tone-gold', dot: 'bg-tone-gold' },
  crimson: { bar: 'bg-tone-crimson', chip: 'bg-tone-crimson/12 hover:bg-tone-crimson/20', text: 'text-tone-crimson', ring: 'ring-tone-crimson', dot: 'bg-tone-crimson' },
  slate: { bar: 'bg-tone-slate', chip: 'bg-tone-slate/12 hover:bg-tone-slate/20', text: 'text-tone-slate', ring: 'ring-tone-slate', dot: 'bg-tone-slate' },
};
