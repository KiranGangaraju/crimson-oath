'use client';

import { useState } from 'react';
import { assetUrl } from '@/lib/api/client';
import { cn } from '@/lib/cn';
import { initials } from '@/lib/format';

const SIZES = { xs: 'size-6 text-[10px]', sm: 'size-8 text-xs', md: 'size-10 text-sm', lg: 'size-16 text-lg', xl: 'size-24 text-2xl' } as const;

/** Profile photo with a deterministic, initials-based fallback. */
export function Avatar({ name, src, size = 'md', className }: { name: string; src: string | null | undefined; size?: keyof typeof SIZES; className?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  const url = assetUrl(src);
  const hue = [...name].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % 360;
  const base = cn('relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-medium select-none ring-2 ring-surface', SIZES[size], className);

  if (url && failed !== url) {
    // eslint-disable-next-line @next/next/no-img-element -- authenticated API image; next/image cannot forward credentials
    return <img src={url} alt="" className={cn(base, 'object-cover')} onError={() => setFailed(url)} loading="lazy" decoding="async" />;
  }
  return (
    <span
      aria-hidden
      className={base}
      style={{ backgroundColor: `oklch(0.9 0.04 ${hue})`, color: `oklch(0.35 0.06 ${hue})` }}
    >
      {initials(name)}
    </span>
  );
}
