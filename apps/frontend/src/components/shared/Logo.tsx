import Link from 'next/link';
import { cn } from '@/lib/cn';

/** Wordmark: two crossed blades on a blood-red blade-cut tile beside the stacked name, CRIMSON / OATH. */
export function Logo({ className, href = '/dashboard', compact = false }: { className?: string; href?: string; /** Mark only, for the collapsed sidebar. */ compact?: boolean }) {
  return (
    <Link href={href} className={cn('group inline-flex items-center gap-2.5 rounded-md text-ink', className)} aria-label="Crimson Oath home">
      <span className="blade-sm relative flex size-9 items-center justify-center bg-accent-gradient shadow-glow">
        <svg viewBox="0 0 24 24" className="size-6 transition-transform duration-500 group-hover:rotate-90" aria-hidden>
          <path d="M4 3 L 15 14 L 14 15 L 3 4 Z" className="fill-white" />
          <path d="M14 15 l3 3 l-1 1 l-3 -3 Z M16 13 l3 3 l-1.6 1.6 l-3 -3 Z" className="fill-white/80" />
          <path d="M20 3 L 9 14 L 10 15 L 21 4 Z" className="fill-white" />
          <path d="M10 15 l-3 3 l1 1 l3 -3 Z M8 13 l-3 3 l1.6 1.6 l3 -3 Z" className="fill-white/80" />
        </svg>
      </span>
      <span className={cn('flex flex-col font-display text-[19px] leading-[0.95] font-bold tracking-[0.1em] uppercase', compact && 'sr-only')}>
        <span className="text-accent">Crimson</span>
        <span>
          Oath<span className="text-accent">.</span>
        </span>
      </span>
    </Link>
  );
}
