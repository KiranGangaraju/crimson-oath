'use client';

import { CalendarClock, Check, CircleHelp, Download, FolderKanban, Lock, MapPin, Pencil, Trash2, Users, X } from 'lucide-react';
import { useCallback, useState } from 'react';
import {
  EVENT_VISIBILITY_LABELS,
  RSVP_LABELS,
  RSVP_RESPONSES,
  type CalendarEventItem,
  type RsvpResponse,
  type RsvpStatus,
} from '@vellum/shared';
import { ErrorState } from '@/components/data-display/ErrorState';
import { LoadingState } from '@/components/data-display/LoadingState';
import { ConfirmationDialog } from '@/components/feedback/ConfirmationDialog';
import { Drawer } from '@/components/feedback/Drawer';
import { Avatar } from '@/components/ui/Avatar';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { invalidateQueries, setQueryData, useApiQuery } from '@/hooks/useApiQuery';
import { useApiMutation } from '@/hooks/useApiMutation';
import { cn } from '@/lib/cn';
import { deleteEvent, downloadIcs, eventKey, EVENTS_KEY, fetchEvent, respondToEvent } from './api';
import { describeEventTime } from './dates';
import { TONES } from './tones';

const RSVP_TONES: Record<RsvpStatus, BadgeTone> = { PENDING: 'neutral', ACCEPTED: 'success', TENTATIVE: 'warning', DECLINED: 'danger' };
const RSVP_ICONS = { ACCEPTED: Check, TENTATIVE: CircleHelp, DECLINED: X } as const;
const RSVP_ACTIONS: Record<RsvpResponse, string> = { ACCEPTED: 'Going', TENTATIVE: 'Maybe', DECLINED: 'Decline' };

export function RsvpBadge({ status }: { status: RsvpStatus }) {
  return <Badge tone={RSVP_TONES[status]}>{RSVP_LABELS[status]}</Badge>;
}

function Detail({ event, onEdit, onDeleted }: { event: CalendarEventItem; onEdit: (event: CalendarEventItem) => void; onDeleted: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const tone = TONES[event.color];

  const rsvp = useApiMutation(
    useCallback((response: RsvpResponse) => respondToEvent(event.id, response), [event.id]),
    {
      successMessage: (e) => `Reply sent: ${RSVP_LABELS[e.myResponse ?? 'PENDING'].toLowerCase()}`,
      onSuccess: (e) => {
        setQueryData(eventKey(e.id), e);
        invalidateQueries(`${EVENTS_KEY}:range`, `${EVENTS_KEY}:upcoming`, 'dashboard');
      },
    },
  );
  const remove = useApiMutation(
    useCallback(() => deleteEvent(event.id), [event.id]),
    {
      successMessage: `“${event.title}” cancelled`,
      invalidate: [`${EVENTS_KEY}:range`, `${EVENTS_KEY}:upcoming`, 'dashboard'],
      onSuccess: () => {
        setConfirming(false);
        onDeleted();
      },
    },
  );

  const going = event.attendees.filter((a) => a.response === 'ACCEPTED').length;

  return (
    <div className="space-y-6">
      <div className={cn('relative overflow-hidden rounded-xl border border-line p-4 pl-5', tone.chip)}>
        <span aria-hidden className={cn('absolute inset-y-0 left-0 w-1.5', tone.bar)} />
        <div aria-hidden className="halftone absolute inset-0 opacity-40 [mask-image:linear-gradient(to_left,black,transparent_70%)]" />
        <p className="relative flex items-start gap-2 text-sm font-medium text-ink">
          <CalendarClock className={cn('mt-0.5 size-4 shrink-0', tone.text)} aria-hidden />
          {describeEventTime(event)}
        </p>
        {event.location && (
          <p className="relative mt-2 flex items-start gap-2 text-sm text-ink-2">
            <MapPin className="mt-0.5 size-4 shrink-0 text-ink-3" aria-hidden />
            <span className="break-words">{event.location}</span>
          </p>
        )}
        <div className="relative mt-3 flex flex-wrap gap-1.5">
          <Badge icon={event.visibility === 'PRIVATE' ? <Lock className="size-3" aria-hidden /> : undefined}>{EVENT_VISIBILITY_LABELS[event.visibility]}</Badge>
          {event.project && (
            <Badge icon={<FolderKanban className="size-3" aria-hidden />}>
              <span className={cn('mr-1 size-1.5 rotate-45', TONES[event.project.color].dot)} aria-hidden />
              {event.project.key} · {event.project.name}
            </Badge>
          )}
        </div>
      </div>

      {event.myResponse && (
        <section aria-labelledby="rsvp-heading" className="glow-frame rounded-xl border border-line bg-surface-2 p-4 shadow-card">
          <div className="flex items-center justify-between gap-2">
            <h3 id="rsvp-heading" className="text-sm font-semibold">
              Your reply
            </h3>
            <RsvpBadge status={event.myResponse} />
          </div>
          <div role="group" aria-label="Reply to this invitation" className="mt-3 grid grid-cols-3 gap-2">
            {RSVP_RESPONSES.map((response) => {
              const Icon = RSVP_ICONS[response];
              const active = event.myResponse === response;
              return (
                <Button
                  key={response}
                  size="sm"
                  variant={active ? 'primary' : 'secondary'}
                  aria-pressed={active}
                  disabled={rsvp.isPending}
                  icon={<Icon className="size-3.5" aria-hidden />}
                  onClick={() => void rsvp.run(response).catch(() => undefined)}
                >
                  {RSVP_ACTIONS[response]}
                </Button>
              );
            })}
          </div>
        </section>
      )}

      {event.description && (
        <section aria-labelledby="desc-heading">
          <h3 id="desc-heading" className="mb-1.5 text-xs font-semibold tracking-[0.12em] text-ink-3 uppercase">
            About
          </h3>
          <p className="text-sm whitespace-pre-wrap text-ink-2">{event.description}</p>
        </section>
      )}

      <section aria-labelledby="people-heading">
        <h3 id="people-heading" className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-[0.12em] text-ink-3 uppercase">
          <Users className="size-3.5" aria-hidden />
          People
          <span className="font-normal tracking-normal normal-case">
            · {event.attendees.length + 1} invited{event.attendees.length > 0 && `, ${going} going`}
          </span>
        </h3>
        <ul className="stagger divide-y divide-line rounded-xl border border-line bg-surface">
          <li className="flex items-center gap-3 px-3 py-2.5">
            <Avatar name={event.organizer.fullName} src={event.organizer.avatarUrl} size="sm" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{event.organizer.fullName}</span>
              <span className="block truncate text-xs text-ink-3">{event.organizer.email}</span>
            </span>
            <Badge tone="accent">Organiser</Badge>
          </li>
          {event.attendees.map((a) => (
            <li key={a.user.id} className="flex items-center gap-3 px-3 py-2.5">
              <Avatar name={a.user.fullName} src={a.user.avatarUrl} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{a.user.fullName}</span>
                <span className="block truncate text-xs text-ink-3">{a.user.email}</span>
              </span>
              <RsvpBadge status={a.response} />
            </li>
          ))}
        </ul>
      </section>

      <div className="flex flex-wrap gap-2 border-t border-line pt-5">
        <Button variant="secondary" size="sm" icon={<Download className="size-4" aria-hidden />} onClick={() => void downloadIcs(event.id)}>
          Add to my calendar (.ics)
        </Button>
        {event.canEdit && (
          <>
            <Button variant="secondary" size="sm" icon={<Pencil className="size-4" aria-hidden />} onClick={() => onEdit(event)}>
              Edit
            </Button>
            <Button variant="ghost" size="sm" className="text-danger hover:bg-danger-soft hover:text-danger" icon={<Trash2 className="size-4" aria-hidden />} onClick={() => setConfirming(true)}>
              Cancel event
            </Button>
          </>
        )}
      </div>

      <ConfirmationDialog
        open={confirming}
        tone="danger"
        title="Cancel this event?"
        description={
          <>
            <span className="font-medium text-ink">{event.title}</span> will be removed from everyone&apos;s calendar
            {event.attendees.length > 0 ? ` and ${event.attendees.length} ${event.attendees.length === 1 ? 'attendee is' : 'attendees are'} notified.` : '.'}
          </>
        }
        confirmLabel="Cancel event"
        pending={remove.isPending}
        onConfirm={() => void remove.run().catch(() => undefined)}
        onCancel={() => setConfirming(false)}
      />
    </div>
  );
}

/** Event details in a side sheet. `preview` (from the visible range) renders instantly while the full record loads. */
export function EventDrawer({ id, preview, onClose, onEdit }: { id: string | null; preview: CalendarEventItem | undefined; onClose: () => void; onEdit: (event: CalendarEventItem) => void }) {
  const query = useApiQuery(id ? eventKey(id) : null, (signal) => fetchEvent(id ?? '', signal));
  const event = query.data && query.data.id === id ? query.data : preview;

  return (
    <Drawer open={id !== null} onClose={onClose} title={event?.title ?? 'Event'} description={event ? `Organised by ${event.isOrganizer ? 'you' : event.organizer.fullName}` : undefined}>
      {query.error && !event ? (
        <ErrorState error={query.error} title="This event isn't available" />
      ) : event ? (
        <Detail key={event.id} event={event} onEdit={onEdit} onDeleted={onClose} />
      ) : (
        <LoadingState rows={4} label="Loading event" />
      )}
    </Drawer>
  );
}
