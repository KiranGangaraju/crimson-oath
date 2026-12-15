'use client';

import { Link2, Megaphone, Send } from 'lucide-react';
import { useCallback, useState } from 'react';
import { FormProvider, useWatch, type UseFormReturn } from 'react-hook-form';
import { broadcastSchema, NOTIFICATION_LIMITS, type BroadcastInput } from '@vellum/shared';
import { ConfirmationDialog } from '@/components/feedback/ConfirmationDialog';
import { FormActions, FormError, FormInput, FormSubmitButton, FormTextarea } from '@/components/forms';
import { Avatar } from '@/components/ui/Avatar';
import { useAuth } from '@/features/auth/AuthProvider';
import { useApiMutation } from '@/hooks/useApiMutation';
import { useZodForm } from '@/hooks/useZodForm';
import { broadcast, INBOX_KEYS } from './api';
import { TypeIcon } from './notification-meta';

const EMPTY: BroadcastInput = { title: '', body: '', link: '' };

/** Live preview of the announcement exactly as recipients will see it in their inbox. */
function AnnouncementPreview({ control }: { control: UseFormReturn<BroadcastInput>['control'] }) {
  const { user } = useAuth();
  const [title, body, link] = useWatch({ control, name: ['title', 'body', 'link'] });
  return (
    <figure aria-label="Preview" className="halftone rounded-xl border border-line bg-sunken p-3">
      <figcaption className="mb-2 text-[11px] font-semibold tracking-[0.14em] text-ink-3 uppercase">Preview</figcaption>
      <div className="relative flex items-start gap-3 rounded-xl border border-line bg-surface-solid p-3 shadow-card">
        <span aria-hidden className="absolute inset-y-3 left-0 w-0.5 rounded-full bg-accent-gradient" />
        <TypeIcon type="system.announcement" size="sm" />
        <div className="min-w-0 flex-1">
          <p className={title.trim() ? 'text-sm leading-5 font-semibold break-words text-ink' : 'text-sm leading-5 text-ink-3 italic'}>
            {title.trim() || 'Your headline appears here'}
          </p>
          <p className="mt-0.5 line-clamp-3 text-[13px] leading-5 break-words whitespace-pre-line text-ink-3">{body.trim() || 'And your message right below it.'}</p>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-3">
            <span className="inline-flex items-center gap-1.5">
              <Avatar name={user.fullName} src={user.avatarUrl} size="xs" />
              <span className="text-ink-2">{user.fullName}</span>
            </span>
            <span aria-hidden>·</span>
            <span>just now</span>
            {link.trim() && (
              <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 font-mono text-[11px] text-accent-text">
                <Link2 className="size-3 shrink-0" aria-hidden />
                <span className="truncate">{link.trim()}</span>
              </span>
            )}
          </p>
        </div>
        <span aria-hidden className="mt-1 size-2.5 shrink-0 rounded-full bg-accent-gradient shadow-[0_0_0_3px_var(--accent-soft),0_0_12px_var(--glow)]" />
      </div>
    </figure>
  );
}

/** Composer for workspace-wide announcements (notifications.broadcast). Sending asks for confirmation first. */
export function AnnouncementComposer() {
  const [pending, setPending] = useState<BroadcastInput | null>(null);
  const review = useCallback((values: BroadcastInput) => {
    setPending(values);
    return Promise.resolve();
  }, []);
  const { form, onSubmit } = useZodForm(broadcastSchema, { defaultValues: EMPTY }, review);

  const send = useApiMutation(useCallback((values: BroadcastInput) => broadcast(values), []), {
    invalidate: INBOX_KEYS,
    successMessage: (r) => (r.recipients === 0 ? 'Sent, but nobody else is in the workspace yet' : `Announcement sent to ${r.recipients} ${r.recipients === 1 ? 'person' : 'people'}`),
  });

  const confirm = async () => {
    if (!pending) return;
    try {
      await send.run(pending);
      form.reset(EMPTY);
      setPending(null);
    } catch {
      setPending(null);
    }
  };

  return (
    <section aria-labelledby="announce-heading" className="glow-frame relative overflow-hidden rounded-xl border border-line bg-surface p-5 shadow-card">
      <div aria-hidden className="speed-lines pointer-events-none absolute inset-y-0 right-0 w-1/2 opacity-40" />
      <div className="relative mb-4 flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent-gradient text-white shadow-glow">
          <Megaphone className="size-4" aria-hidden />
        </span>
        <div>
          <h2 id="announce-heading" className="font-display text-lg leading-6 font-bold">Announcement</h2>
          <p className="text-[13px] text-ink-3">Reaches every active member&apos;s bell at once.</p>
        </div>
      </div>
      <FormProvider {...form}>
        <form onSubmit={onSubmit} noValidate className="relative space-y-4">
          <FormError />
          <FormInput name="title" label="Headline" required maxLength={NOTIFICATION_LIMITS.titleMax} placeholder="Office closed on Friday" />
          <FormTextarea name="body" label="Message" required rows={3} maxLength={NOTIFICATION_LIMITS.bodyMax} />
          <FormInput name="link" label="Link" hint="Optional. A page inside Crimson Oath, e.g. /calendar" placeholder="/calendar" maxLength={NOTIFICATION_LIMITS.linkMax} />
          <AnnouncementPreview control={form.control} />
          <FormActions>
            <FormSubmitButton icon={<Send className="size-4" />}>Review and send</FormSubmitButton>
          </FormActions>
        </form>
      </FormProvider>
      <ConfirmationDialog
        open={pending !== null}
        title="Send this announcement?"
        description="Everyone in the workspace will get it right away. Announcements can't be unsent."
        confirmLabel="Send to everyone"
        pending={send.isPending}
        onConfirm={() => void confirm()}
        onCancel={() => setPending(null)}
      >
        {pending && (
          <div className="rounded-lg border border-line bg-sunken p-3 text-sm">
            <p className="font-semibold break-words text-ink">{pending.title}</p>
            <p className="mt-1 line-clamp-4 break-words whitespace-pre-line text-ink-2">{pending.body}</p>
          </div>
        )}
      </ConfirmationDialog>
    </section>
  );
}
