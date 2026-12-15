import type { ReactNode } from 'react';
import { Skeleton } from '@/components/ui/Skeleton';

/** A headline figure. Numbers use proportional figures; context sits beneath in secondary ink. */
export function StatCard({ label, value, hint, icon, loading }: { label: string; value: ReactNode; hint?: ReactNode; icon?: ReactNode; loading?: boolean }) {
  return (
    <section className="rounded-xl border border-line bg-surface p-5 shadow-card">
      <div className="flex items-center justify-between">
        <h3 className="text-[13px] font-medium text-ink-3">{label}</h3>
        {icon && <span className="text-ink-3 [&>svg]:size-4">{icon}</span>}
      </div>
      {loading ? (
        <Skeleton className="mt-3 h-8 w-24" />
      ) : (
        <p className="mt-2 font-display text-[32px] leading-10 font-medium tracking-tight text-ink">{value}</p>
      )}
      {hint && !loading && <p className="mt-1 text-[13px] text-ink-3">{hint}</p>}
    </section>
  );
}
