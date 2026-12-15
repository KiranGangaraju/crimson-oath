import type { CalendarEventItem, EventPayload, EventProjectRef, EventReschedulePayload, RsvpResponse } from '@vellum/shared';
import { api, buildUrl, ensureFreshSession } from '@/lib/api/client';

export const EVENTS_KEY = 'events';
export const EVENT_PROJECTS_KEY = 'events:projects';

export const eventsKey = (from: string, to: string) => `${EVENTS_KEY}:range:${from}:${to}`;
export const eventKey = (id: string) => `${EVENTS_KEY}:detail:${id}`;
export const upcomingKey = (limit: number) => `${EVENTS_KEY}:upcoming:${limit}`;

export const fetchEvents = (from: string, to: string, signal?: AbortSignal) => api.get<CalendarEventItem[]>('/events', { query: { from, to }, signal });
export const fetchEvent = (id: string, signal?: AbortSignal) => api.get<CalendarEventItem>(`/events/${id}`, { signal });
export const fetchUpcoming = (limit: number, signal?: AbortSignal) => api.get<CalendarEventItem[]>('/events/upcoming', { query: { limit }, signal });
export const fetchEventProjects = (signal?: AbortSignal) => api.get<EventProjectRef[]>('/events/projects', { signal });

export const createEvent = (payload: EventPayload) => api.post<CalendarEventItem>('/events', payload);
export const replaceEvent = (id: string, payload: EventPayload) => api.put<CalendarEventItem>(`/events/${id}`, payload);
export const rescheduleEvent = (id: string, payload: EventReschedulePayload) => api.patch<CalendarEventItem>(`/events/${id}`, payload);
export const deleteEvent = (id: string) => api.delete(`/events/${id}`);
export const respondToEvent = (id: string, response: RsvpResponse) => api.put<CalendarEventItem>(`/events/${id}/rsvp`, { response });

export async function downloadIcs(id: string): Promise<void> {
  await ensureFreshSession();
  window.location.assign(buildUrl(`/events/${id}/ics`));
}
