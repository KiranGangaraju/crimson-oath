import Link from 'next/link';
import { cn } from '@/lib/cn';

/** Wordmark: a folded-corner leaf (vellum sheet) beside a serif name. */
export function Logo({ className, href = '/dashboard' }: { className?: string; href?: string }) {
  return (
    <Link href={href} className={cn('inline-flex items-center gap-2.5 rounded-sm text-ink', className)} aria-label="Vellum home">
      <svg viewBox="0 0 28 28" className="size-7" aria-hidden>
        <path d="M6 3h11l6 6v15a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z" className="fill-accent" />
        <path d="M17 3v5a1 1 0 0 0 1 1h5" className="fill-accent-soft" />
        <path d="M9.5 14.5 12.5 19l5-9" fill="none" className="stroke-accent-ink" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="font-display text-xl font-medium tracking-tight">Vellum</span>
    </Link>
  );
}
