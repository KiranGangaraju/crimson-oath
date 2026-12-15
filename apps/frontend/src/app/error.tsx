'use client';

import { ErrorState } from '@/components/data-display/ErrorState';

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-6">
      <ErrorState error={error} onRetry={reset} title="Something went wrong" />
    </main>
  );
}
