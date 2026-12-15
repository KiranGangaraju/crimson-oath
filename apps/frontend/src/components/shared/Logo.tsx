import Link from 'next/link';
import { cn } from '@/lib/cn';

/** Wordmark: a five-petal crest in a glowing gradient disc beside a rounded display name. */
export function Logo({ className, href = '/dashboard' }: { className?: string; href?: string }) {
  return (
    <Link href={href} className={cn('group inline-flex items-center gap-2.5 rounded-md text-ink', className)} aria-label="Vellum home">
      <span className="relative flex size-9 items-center justify-center rounded-xl bg-accent-gradient shadow-glow transition-transform duration-500 ease-[var(--ease-spring)] group-hover:rotate-[72deg]">
        <svg viewBox="-12 -12 24 24" className="size-6" aria-hidden>
          {[0, 72, 144, 216, 288].map((deg) => (
            <ellipse key={deg} cx="0" cy="-5.4" rx="3.6" ry="5.6" transform={`rotate(${deg})`} className="fill-white/90" />
          ))}
          <circle r="2.2" className="fill-accent" />
        </svg>
      </span>
      <span className="font-display text-[22px] leading-none font-black tracking-tight">
        Vellum<span className="text-gradient">.</span>
      </span>
    </Link>
  );
}
