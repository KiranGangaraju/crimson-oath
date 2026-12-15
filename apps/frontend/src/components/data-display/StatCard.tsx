import type { ReactNode } from 'react';
import { Skeleton } from '@/components/ui/Skeleton';

/** A headline figure on a glowing glass tile; the icon sits in a gradient chip. */
export function StatCard({ label, value, hint, icon, loading }: { label: string; value: ReactNode; hint?: ReactNode; icon?: ReactNode; loading?: boolean }) {
  return (
    <section className="glow-frame group relative overflow-hidden rounded-xl border border-line bg-surface p-5 shadow-card transition-transform duration-300 hover:-translate-y-0.5">
      <div aria-hidden className="absolute -top-10 -right-10 size-32 rounded-full bg-accent-soft blur-2xl transition-transform duration-500 group-hover:scale-125" />
      <div className="relative flex items-center justify-between">
        <h3 className="text-[13px] font-semibold text-ink-2">{label}</h3>
        {icon && (
          <span className="flex size-9 items-center justify-center rounded-xl bg-accent-gradient text-white shadow-glow [&>svg]:size-4">{icon}</span>
        )}
      </div>
      {loading ? (
        <Skeleton className="mt-3 h-9 w-24" />
      ) : (
        <p className="relative mt-3 font-display text-[34px] leading-10 font-black tracking-tight text-ink">{value}</p>
      )}
      {hint && !loading && <p className="relative mt-1 text-[13px] text-ink-3">{hint}</p>}
    </section>
  );
}
