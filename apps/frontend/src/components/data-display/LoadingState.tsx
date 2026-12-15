import { Skeleton } from '@/components/ui/Skeleton';
import { Spinner } from '@/components/ui/Spinner';

/** Content-shaped placeholder: `rows` skeleton lines, or a centred spinner for whole-page waits. */
export function LoadingState({ rows, label = 'Loading' }: { rows?: number; label?: string }) {
  if (!rows) {
    return (
      <div className="flex min-h-48 items-center justify-center gap-3 text-sm text-ink-3" role="status">
        <Spinner className="size-5" label={label} />
        <span>{label}…</span>
      </div>
    );
  }
  return (
    <div className="space-y-3 p-4" role="status" aria-label={label}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3">
          <Skeleton className="size-9 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-2/5" />
            <Skeleton className="h-3 w-1/4" />
          </div>
        </div>
      ))}
    </div>
  );
}
