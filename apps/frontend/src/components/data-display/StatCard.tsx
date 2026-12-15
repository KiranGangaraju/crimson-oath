import type { ReactNode } from 'react';
import { CountUp } from '@/components/ui/CountUp';
import { Skeleton } from '@/components/ui/Skeleton';

/**
 * A headline figure on a glowing glass tile; the icon sits in a gradient chip. A string or number value counts up
 * when it arrives (and from old to new when it changes), with a short accent stroke drawn beneath it.
 */
export function StatCard({ label, value, hint, icon, loading }: { label: string; value: ReactNode; hint?: ReactNode; icon?: ReactNode; loading?: boolean }) {
  const countable = typeof value === 'string' || typeof value === 'number';
  return (
    <section className="glow-frame group relative overflow-hidden rounded-xl border border-line bg-surface p-5 shadow-card transition-transform duration-300 hover:-translate-y-0.5">
      <div aria-hidden className="absolute -top-10 -right-10 size-32 rounded-full bg-accent-soft blur-2xl transition-transform duration-500 group-hover:scale-125" />
      <div className="relative flex items-center justify-between">
        <h3 className="text-[13px] font-semibold text-ink-2">{label}</h3>
        {icon && (
          <span className="blade-sm flex size-9 items-center justify-center bg-accent-gradient text-white shadow-glow [&>svg]:size-4">{icon}</span>
        )}
      </div>
      {loading ? (
        <Skeleton className="mt-3 h-9 w-24" />
      ) : (
        <>
          <p className="relative mt-3 font-display text-[38px] leading-10 font-bold tracking-tight text-ink">
            {countable ? <CountUp value={value} className="origin-left" /> : value}
          </p>
          <span aria-hidden className="relative mt-2 block h-0.5 w-10 origin-left animate-grow-x bg-accent-gradient" />
        </>
      )}
      {hint && !loading && <p className="relative mt-1.5 text-[13px] text-ink-3">{hint}</p>}
    </section>
  );
}
