/* API contracts (types + zod schemas) for the calendar module. */
import { z } from 'zod';
import { ACCENT_COLORS, EVENT_VISIBILITIES, type AccentColor, type EventVisibility, type RsvpStatus } from '../constants';
import type { UserRef } from '../types';

export const CALENDAR_LIMITS = {
  titleMax: 160,
  descriptionMax: 4000,
  locationMax: 200,
  attendeesMax: 50,
  /** Longest window GET /events accepts. */
  rangeMaxDays: 62,
  /** Longest a single event may last. */
  durationMaxDays: 14,
  upcomingDefault: 5,
  upcomingMax: 20,
} as const;

/** Responses an attendee can give; PENDING is only ever set by the server. */
export const RSVP_RESPONSES = ['ACCEPTED', 'TENTATIVE', 'DECLINED'] as const;
export type RsvpResponse = (typeof RSVP_RESPONSES)[number];

export const RSVP_LABELS: Record<RsvpStatus, string> = {
  PENDING: 'Awaiting reply',
  ACCEPTED: 'Going',
  TENTATIVE: 'Maybe',
  DECLINED: 'Not going',
};

export const EVENT_VISIBILITY_LABELS: Record<EventVisibility, string> = {
  PRIVATE: 'Private',
  ATTENDEES: 'Attendees',
  WORKSPACE: 'Workspace',
};

export const EVENT_VISIBILITY_HINTS: Record<EventVisibility, string> = {
  PRIVATE: 'Only you and the people you invite.',
  ATTENDEES: 'Attendees, plus calendar managers.',
  WORKSPACE: 'Everyone in the workspace can see it.',
};

export const ACCENT_COLOR_LABELS: Record<AccentColor, string> = {
  sakura: 'Sakura',
  ocean: 'Ocean',
  forest: 'Forest',
  sunset: 'Sunset',
  violet: 'Violet',
  gold: 'Gold',
  crimson: 'Crimson',
  slate: 'Slate',
};

export interface EventProjectRef {
  id: string;
  key: string;
  name: string;
  color: AccentColor;
}

export interface EventAttendeeInfo {
  user: UserRef;
  response: RsvpStatus;
  respondedAt: string | null;
}

export interface CalendarEventItem {
  id: string;
  title: string;
  description: string | null;
  location: string | null;
  /** ISO instant. All-day events start at 00:00 UTC of their first day. */
  startsAt: string;
  /** ISO instant, exclusive. All-day events end at 00:00 UTC of the day after their last day. */
  endsAt: string;
  allDay: boolean;
  color: AccentColor;
  visibility: EventVisibility;
  organizer: UserRef;
  project: EventProjectRef | null;
  attendees: EventAttendeeInfo[];
  /** The current user's RSVP, or null when they are not an attendee (e.g. the organiser). */
  myResponse: RsvpStatus | null;
  isOrganizer: boolean;
  canEdit: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Body of POST /events and PUT /events/:id. */
export interface EventPayload {
  title: string;
  description?: string;
  location?: string;
  startsAt: string;
  endsAt: string;
  allDay: boolean;
  color: AccentColor;
  visibility: EventVisibility;
  attendeeIds: string[];
  projectId?: string | null;
}

/** Body of PATCH /events/:id (drag-and-drop reschedule). */
export interface EventReschedulePayload {
  startsAt: string;
  endsAt: string;
  allDay?: boolean;
}

export interface RsvpPayload {
  response: RsvpResponse;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DAY_MS = 86_400_000;

/** Builds the API window from form values. Dates and times are the user's local wall clock; all-day dates are floating. */
export function eventWindowFromForm(values: { allDay: boolean; startDate: string; startTime: string; endDate: string; endTime: string }): { startsAt: string; endsAt: string } {
  if (values.allDay) {
    const start = new Date(`${values.startDate}T00:00:00.000Z`);
    const lastDay = new Date(`${values.endDate}T00:00:00.000Z`);
    return { startsAt: start.toISOString(), endsAt: new Date(lastDay.getTime() + DAY_MS).toISOString() };
  }
  return {
    startsAt: new Date(`${values.startDate}T${values.startTime}:00`).toISOString(),
    endsAt: new Date(`${values.endDate}T${values.endTime}:00`).toISOString(),
  };
}

export const eventFormSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, 'Give the event a title')
      .max(CALENDAR_LIMITS.titleMax, `Title must be at most ${CALENDAR_LIMITS.titleMax} characters`),
    description: z
      .string()
      .trim()
      .max(CALENDAR_LIMITS.descriptionMax, `Description must be at most ${CALENDAR_LIMITS.descriptionMax} characters`),
    location: z
      .string()
      .trim()
      .max(CALENDAR_LIMITS.locationMax, `Location must be at most ${CALENDAR_LIMITS.locationMax} characters`),
    allDay: z.boolean(),
    startDate: z.string().regex(DATE_RE, 'Choose a start date'),
    startTime: z.string(),
    endDate: z.string().regex(DATE_RE, 'Choose an end date'),
    endTime: z.string(),
    color: z.enum(ACCENT_COLORS),
    visibility: z.enum(EVENT_VISIBILITIES),
    attendeeIds: z.array(z.uuid()).max(CALENDAR_LIMITS.attendeesMax, `Invite at most ${CALENDAR_LIMITS.attendeesMax} people`),
    projectId: z.union([z.literal(''), z.uuid('Invalid selection')]),
  })
  .superRefine((data, ctx) => {
    if (!data.allDay) {
      if (!TIME_RE.test(data.startTime)) ctx.addIssue({ code: 'custom', path: ['startTime'], message: 'Choose a start time' });
      if (!TIME_RE.test(data.endTime)) ctx.addIssue({ code: 'custom', path: ['endTime'], message: 'Choose an end time' });
      if (!TIME_RE.test(data.startTime) || !TIME_RE.test(data.endTime)) return;
    }
    if (!DATE_RE.test(data.startDate) || !DATE_RE.test(data.endDate)) return;
    const { startsAt, endsAt } = eventWindowFromForm(data);
    const duration = Date.parse(endsAt) - Date.parse(startsAt);
    if (Number.isNaN(duration)) return;
    if (duration <= 0) {
      ctx.addIssue({ code: 'custom', path: [data.allDay ? 'endDate' : 'endTime'], message: 'The event must end after it starts' });
    } else if (duration > CALENDAR_LIMITS.durationMaxDays * DAY_MS) {
      ctx.addIssue({ code: 'custom', path: ['endDate'], message: `An event can last at most ${CALENDAR_LIMITS.durationMaxDays} days` });
    }
  });
export type EventFormInput = z.infer<typeof eventFormSchema>;
