import { CloudOff, RotateCw } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { errorMessage, isApiError } from '@/lib/api/errors';
import { EmptyState } from './EmptyState';

export function ErrorState({ error, onRetry, title = "We couldn't load this" }: { error: unknown; onRetry?: () => void; title?: string }) {
  const notFound = isApiError(error) && error.status === 404;
  return (
    <div role="alert">
      <EmptyState
        icon={<CloudOff />}
        title={notFound ? 'Not found' : title}
        description={
          <>
            {notFound ? 'It may have been deleted, or you may not have access to it.' : errorMessage(error)}
            {isApiError(error) && error.requestId && <span className="mt-2 block font-mono text-xs text-ink-3">Reference {error.requestId.slice(0, 8)}</span>}
          </>
        }
        action={
          onRetry && !notFound ? (
            <Button variant="secondary" icon={<RotateCw className="size-4" />} onClick={onRetry}>
              Try again
            </Button>
          ) : undefined
        }
      />
    </div>
  );
}
