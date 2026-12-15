import { cn } from '@/lib/cn';

export function Skeleton({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'block animate-shimmer rounded-sm bg-[linear-gradient(90deg,var(--sunken)_25%,var(--surface-2)_50%,var(--sunken)_75%)] bg-[length:200%_100%]',
        className,
      )}
    />
  );
}
