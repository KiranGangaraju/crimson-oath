'use client';

import { CalendarClock, Eraser, Save } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { API_LOG_LIMITS, apiLogPurgeSchema, apiLogSettingsSchema } from '@vellum/shared';
import { ErrorState } from '@/components/data-display/ErrorState';
import { ConfirmationDialog } from '@/components/feedback/ConfirmationDialog';
import { Button } from '@/components/ui/Button';
import { DatePicker } from '@/components/ui/DatePicker';
import { Input } from '@/components/ui/Input';
import { Skeleton } from '@/components/ui/Skeleton';
import { useApiMutation } from '@/hooks/useApiMutation';
import { setQueryData, useApiQuery } from '@/hooks/useApiQuery';
import { formatDate, formatNumber } from '@/lib/format';
import { fetchSettings, LOGS_KEY, purgeRequests, saveSettings, SETTINGS_KEY } from './api';

const todayLocal = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

export function LogSettingsPanel() {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <RetentionCard />
      <PurgeCard />
    </div>
  );
}

function Panel({ icon, title, description, children }: { icon: ReactNode; title: string; description: string; children: ReactNode }) {
  return (
    <section className="blade glow-frame relative overflow-hidden rounded-xl border border-line bg-surface p-6 shadow-card">
      <div aria-hidden className="halftone pointer-events-none absolute -top-6 -right-6 size-40 opacity-40" />
      <header className="relative mb-5 flex items-start gap-3">
        <span className="blade-sm flex size-10 shrink-0 items-center justify-center bg-accent-gradient text-white shadow-glow [&>svg]:size-5">{icon}</span>
        <div>
          <h2 className="slash-underline inline-block pb-1.5 font-display text-[15px] font-black tracking-wider uppercase">{title}</h2>
          <p className="mt-0.5 text-[13px] text-ink-3">{description}</p>
        </div>
      </header>
      <div className="relative">{children}</div>
    </section>
  );
}

function RetentionCard() {
  const settings = useApiQuery(SETTINGS_KEY, fetchSettings);
  const [draft, setDraft] = useState<string | null>(null);
  const value = draft ?? (settings.data ? String(settings.data.retentionDays) : '');
  const parsed = apiLogSettingsSchema.safeParse({ retentionDays: value.trim() === '' ? NaN : Number(value) });
  const error = draft !== null && !parsed.success ? (parsed.error.issues[0]?.message ?? 'Enter a valid number of days') : null;
  const save = useApiMutation(saveSettings, {
    successMessage: (r) => `Logs are now kept for ${r.retentionDays} day${r.retentionDays === 1 ? '' : 's'}`,
    onSuccess: (r) => {
      setQueryData(SETTINGS_KEY, r);
      setDraft(null);
    },
  });
  const dirty = parsed.success && settings.data !== undefined && parsed.data.retentionDays !== settings.data.retentionDays;

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (parsed.success && dirty) void save.run(parsed.data).catch(() => undefined);
  };

  return (
    <Panel icon={<CalendarClock />} title="Retention" description="Request logs older than this are deleted automatically every hour.">
      {settings.error ? (
        <ErrorState error={settings.error} onRetry={settings.refetch} />
      ) : !settings.data ? (
        <Skeleton className="h-10 w-48" />
      ) : (
        <form onSubmit={onSubmit} noValidate className="space-y-4">
          <div>
            <label htmlFor="retention-days" className="mb-1.5 block text-sm font-medium text-ink">
              Keep request logs for
            </label>
            <div className="flex flex-wrap items-start gap-3">
              <Input
                id="retention-days"
                type="number"
                inputMode="numeric"
                min={API_LOG_LIMITS.retentionDaysMin}
                max={API_LOG_LIMITS.retentionDaysMax}
                value={value}
                onChange={(e) => setDraft(e.target.value)}
                invalid={Boolean(error)}
                aria-describedby={error ? 'retention-error' : 'retention-hint'}
                trailing={<span className="pr-3 text-[13px] text-ink-3">days</span>}
                className="tabular w-40"
              />
              <Button type="submit" icon={<Save className="size-4" />} loading={save.isPending} disabled={!dirty}>
                Save
              </Button>
            </div>
            {error ? (
              <p id="retention-error" role="alert" className="mt-1.5 text-[13px] text-danger">
                {error}
              </p>
            ) : (
              <p id="retention-hint" className="mt-1.5 text-[13px] text-ink-3">
                Between {API_LOG_LIMITS.retentionDaysMin} and {API_LOG_LIMITS.retentionDaysMax} days. Changes are recorded in the audit trail.
              </p>
            )}
          </div>
        </form>
      )}
    </Panel>
  );
}

function PurgeCard() {
  const [date, setDate] = useState('');
  const [confirming, setConfirming] = useState(false);
  const before = date ? new Date(`${date}T00:00:00`).toISOString() : '';
  const parsed = apiLogPurgeSchema.safeParse({ before });
  const error = date && !parsed.success ? (parsed.error.issues[0]?.message ?? 'Choose a valid date') : null;
  const purge = useApiMutation(purgeRequests, {
    successMessage: (r) => (r.deleted ? `Deleted ${formatNumber(r.deleted)} log entr${r.deleted === 1 ? 'y' : 'ies'}` : 'Nothing to delete: no entries were that old'),
    invalidate: [LOGS_KEY],
    onSuccess: () => {
      setConfirming(false);
      setDate('');
    },
  });

  return (
    <Panel icon={<Eraser />} title="Purge logs" description="Permanently delete request logs created before a date. The audit trail records who purged what.">
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (parsed.success) setConfirming(true);
        }}
        className="space-y-4"
      >
        <div>
          <label htmlFor="purge-before" className="mb-1.5 block text-sm font-medium text-ink">
            Delete entries older than
          </label>
          <div className="flex flex-wrap items-start gap-3">
            <DatePicker id="purge-before" value={date} max={todayLocal()} onChange={(e) => setDate(e.target.value)} invalid={Boolean(error)} aria-describedby={error ? 'purge-error' : undefined} />
            <Button type="submit" variant="danger" icon={<Eraser className="size-4" />} disabled={!parsed.success}>
              Purge…
            </Button>
          </div>
          {error && (
            <p id="purge-error" role="alert" className="mt-1.5 text-[13px] text-danger">
              {error}
            </p>
          )}
        </div>
      </form>
      <ConfirmationDialog
        open={confirming}
        tone="danger"
        title="Purge request logs?"
        description={
          <>
            Every request log created before <strong className="text-ink">{date ? formatDate(date) : ''}</strong> will be deleted. This cannot be undone.
          </>
        }
        confirmLabel="Purge logs"
        pending={purge.isPending}
        onCancel={() => setConfirming(false)}
        onConfirm={() => void purge.run(before).catch(() => undefined)}
      />
    </Panel>
  );
}
