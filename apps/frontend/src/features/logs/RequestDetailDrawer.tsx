'use client';

import { Trash2, UserRound } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { statusClassOf, type ApiRequestLogEntry } from '@vellum/shared';
import { ErrorState } from '@/components/data-display/ErrorState';
import { LoadingState } from '@/components/data-display/LoadingState';
import { Drawer } from '@/components/feedback/Drawer';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/features/auth/AuthProvider';
import { useApiMutation } from '@/hooks/useApiMutation';
import { useApiQuery } from '@/hooks/useApiQuery';
import { describeDevice, formatDateTime } from '@/lib/format';
import { deleteRequest, fetchRequest, LOGS_KEY } from './api';
import { DurationBar, EncryptedMark, formatMs, MethodBadge, STATUS_LABELS, StatusPill } from './LogBadges';

export function RequestDetailDrawer({
  id,
  fallback,
  p95,
  onClose,
  onFilterUser,
}: {
  id: string | null;
  fallback: ApiRequestLogEntry | undefined;
  p95: number | undefined;
  onClose: () => void;
  onFilterUser: (userId: string) => void;
}) {
  const { can } = useAuth();
  const detail = useApiQuery(id ? `${LOGS_KEY}:entry:${id}` : null, (signal) => fetchRequest(id!, signal));
  // The query keeps the previous entry while a new one loads; only show data for the selected id.
  const entry = detail.data?.id === id ? detail.data : fallback?.id === id ? fallback : undefined;
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const confirming = id !== null && confirmingId === id;
  const remove = useApiMutation((entryId: string) => deleteRequest(entryId), {
    successMessage: 'Log entry deleted',
    invalidate: [`${LOGS_KEY}:requests`, `${LOGS_KEY}:stats`],
    onSuccess: onClose,
  });

  return (
    <Drawer
      open={Boolean(id)}
      onClose={onClose}
      title="Request details"
      description={entry ? <span className="font-mono text-[12px]">{entry.requestId}</span> : undefined}
      footer={
        entry && can('logs.manage') ? (
          confirming ? (
            <>
              <Button variant="secondary" onClick={() => setConfirmingId(null)} disabled={remove.isPending}>
                Keep it
              </Button>
              <Button variant="danger" icon={<Trash2 className="size-4" />} loading={remove.isPending} onClick={() => void remove.run(entry.id).catch(() => undefined)}>
                Confirm delete
              </Button>
            </>
          ) : (
            <Button variant="secondary" icon={<Trash2 className="size-4" />} onClick={() => setConfirmingId(entry.id)}>
              Delete entry
            </Button>
          )
        ) : undefined
      }
    >
      {!entry ? (
        detail.error ? <ErrorState error={detail.error} onRetry={detail.refetch} title="This entry is no longer available" /> : <LoadingState rows={6} />
      ) : (
        <div className="space-y-6">
          <div className="blade glow-frame relative overflow-hidden rounded-lg border border-line bg-sunken p-4">
            <div aria-hidden className="speed-lines pointer-events-none absolute inset-0 opacity-40" />
            <div className="relative flex flex-wrap items-center gap-2">
              <MethodBadge method={entry.method} />
              <StatusPill status={entry.status} />
              <span className="text-[12px] text-ink-3">{STATUS_LABELS[statusClassOf(entry.status)]}</span>
              <span className="ml-auto">
                <EncryptedMark encrypted={entry.encrypted} />
              </span>
            </div>
            <p className="relative mt-3 font-mono text-[13px] break-all text-ink">{entry.path}</p>
            {entry.route && entry.route !== entry.path && <p className="relative mt-1 font-mono text-[12px] break-all text-ink-3">route {entry.route}</p>}
          </div>

          <dl className="grid grid-cols-[8rem_1fr] gap-x-4 gap-y-3 text-[13px]">
            <Row label="Time">
              <time dateTime={entry.createdAt}>{formatDateTime(entry.createdAt)}</time>
              <span className="block font-mono text-[11px] text-ink-3">{entry.createdAt}</span>
            </Row>
            <Row label="Duration">
              <span className="flex items-center gap-3">
                <DurationBar ms={entry.durationMs} p95={p95} />
                {p95 ? <span className="text-[12px] text-ink-3">p95 (24h) {formatMs(p95)}</span> : null}
              </span>
            </Row>
            <Row label="Channel">
              <EncryptedMark encrypted={entry.encrypted} withLabel />
            </Row>
            <Row label="User">
              {entry.user ? (
                <span className="flex flex-wrap items-center gap-2">
                  <Avatar name={entry.user.fullName} src={entry.user.avatarUrl} size="xs" />
                  <span>
                    <span className="block text-ink">{entry.user.fullName}</span>
                    <span className="block text-[12px] text-ink-3">{entry.user.email}</span>
                  </span>
                  <Button variant="link" size="sm" icon={<UserRound className="size-3.5" />} onClick={() => onFilterUser(entry.user!.id)}>
                    Only this user
                  </Button>
                </span>
              ) : (
                <span className="text-ink-3">Anonymous (not signed in)</span>
              )}
            </Row>
            <Row label="IP address">
              <span className="font-mono">{entry.ipAddress ?? '—'}</span>
            </Row>
            <Row label="Device">
              <span className="block">{describeDevice(entry.userAgent)}</span>
              {entry.userAgent && <span className="block font-mono text-[11px] break-all text-ink-3">{entry.userAgent}</span>}
            </Row>
            <Row label="Request ID">
              <span className="font-mono text-[12px] break-all">{entry.requestId}</span>
            </Row>
          </dl>

          <p className="rounded-md border border-line bg-surface-2 px-3 py-2 text-[12px] text-ink-3">
            Logs hold metadata only. Request and response bodies, query values and headers are never stored.
          </p>
        </div>
      )}
    </Drawer>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="pt-0.5 text-[12px] font-medium tracking-wide text-ink-3 uppercase">{label}</dt>
      <dd className="min-w-0 text-ink">{children}</dd>
    </>
  );
}
