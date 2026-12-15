'use client';

import { BellRing, Mail, SlidersHorizontal } from 'lucide-react';
import { useCallback, useState } from 'react';
import type { NotificationPreferenceRow } from '@vellum/shared';
import { ErrorState } from '@/components/data-display/ErrorState';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { useApiMutation } from '@/hooks/useApiMutation';
import { setQueryData, useApiQuery } from '@/hooks/useApiQuery';
import { cn } from '@/lib/cn';
import { fetchPreferences, PREFERENCES_KEY, savePreferences } from './api';
import { TypeIcon } from './notification-meta';

type Channel = 'inApp' | 'email';

/** Compact switch for table cells: the column header and row label are its visible label. */
function ChannelSwitch({ checked, onChange, label }: { checked: boolean; onChange: (checked: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex h-6 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200',
        checked ? 'bg-accent-gradient shadow-glow' : 'bg-line-strong',
      )}
    >
      <span className={cn('inline-block size-5 rounded-full bg-surface-solid shadow-card transition-transform duration-200', checked ? 'translate-x-[18px]' : 'translate-x-0.5')} />
    </button>
  );
}

const sameRows = (a: readonly NotificationPreferenceRow[], b: readonly NotificationPreferenceRow[] | undefined) =>
  b !== undefined && a.length === b.length && a.every((row, i) => row.inApp === b[i]?.inApp && row.email === b[i]?.email);

/** Per-type delivery choices. Edits stay local until saved, then replace the stored set in one PUT. */
export function NotificationPreferences() {
  const prefs = useApiQuery(PREFERENCES_KEY, fetchPreferences);
  const [draft, setDraft] = useState<NotificationPreferenceRow[] | null>(null);
  const rows = draft ?? prefs.data;
  const dirty = draft !== null && !sameRows(draft, prefs.data);

  const save = useApiMutation(
    useCallback(
      (list: NotificationPreferenceRow[]) => savePreferences({ preferences: list.map(({ type, inApp, email }) => ({ type, inApp, email })) }),
      [],
    ),
    {
      successMessage: 'Notification preferences saved',
      onSuccess: (result) => {
        setQueryData(PREFERENCES_KEY, result);
        setDraft(null);
      },
    },
  );

  const change = (type: NotificationPreferenceRow['type'], channel: Channel, value: boolean) =>
    setDraft((rows ?? []).map((row) => (row.type === type ? { ...row, [channel]: value } : row)));

  return (
    <section aria-labelledby="prefs-heading" className="glow-frame rounded-xl border border-line bg-surface p-5 shadow-card">
      <div className="mb-4 flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
          <SlidersHorizontal className="size-4" aria-hidden />
        </span>
        <div>
          <h2 id="prefs-heading" className="font-display text-lg leading-6 font-bold">Preferences</h2>
          <p className="text-[13px] text-ink-3">Choose how each kind of update reaches you.</p>
        </div>
      </div>

      {prefs.error && !rows ? (
        <ErrorState error={prefs.error} onRetry={prefs.refetch} />
      ) : !rows ? (
        <div className="space-y-3" role="status" aria-label="Loading preferences">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-9 w-full" />
          ))}
        </div>
      ) : (
        <>
          <div className="-mx-2 overflow-x-auto">
            <table className="w-full border-separate border-spacing-0 text-sm">
              <caption className="sr-only">Notification delivery preferences</caption>
              <thead>
                <tr className="text-[11px] font-semibold tracking-[0.12em] text-ink-3 uppercase">
                  <th scope="col" className="px-2 pb-2 text-left font-semibold">Notify me when</th>
                  <th scope="col" className="w-14 px-1 pb-2 text-center font-semibold">
                    <span className="inline-flex flex-col items-center gap-0.5">
                      <BellRing className="size-3.5" aria-hidden />
                      In-app
                    </span>
                  </th>
                  <th scope="col" className="w-14 px-1 pb-2 text-center font-semibold">
                    <span className="inline-flex flex-col items-center gap-0.5">
                      <Mail className="size-3.5" aria-hidden />
                      Email
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.type} className="group">
                    <th scope="row" className="border-t border-line px-2 py-2.5 text-left font-normal">
                      <span className="flex items-center gap-2.5">
                        <TypeIcon type={row.type} size="xs" />
                        <span className="text-[13px] leading-5 text-ink-2 group-hover:text-ink">{row.label}</span>
                      </span>
                    </th>
                    <td className="border-t border-line px-1 py-2.5 text-center">
                      <ChannelSwitch checked={row.inApp} onChange={(v) => change(row.type, 'inApp', v)} label={`In-app: ${row.label}`} />
                    </td>
                    <td className="border-t border-line px-1 py-2.5 text-center">
                      <ChannelSwitch checked={row.email} onChange={(v) => change(row.type, 'email', v)} label={`Email: ${row.label}`} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-ink-3">Turning off in-app keeps that kind of update out of your bell and inbox.</p>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setDraft(null)} disabled={!dirty || save.isPending}>
              Reset
            </Button>
            <Button size="sm" onClick={() => void save.run(rows).catch(() => undefined)} disabled={!dirty} loading={save.isPending}>
              Save preferences
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
