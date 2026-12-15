import type { CalendarEventItem } from '@vellum/shared';

/**
 * Calendar maths on "day numbers" (whole days since 1970-01-01 of a wall-clock date). Timed events are placed by
 * the viewer's local clock; all-day events are floating dates stored as whole UTC days, so they land on the same
 * date in every time zone.
 */
export const DAY_MS = 86_400_000;
export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

const pad = (n: number) => String(n).padStart(2, '0');
const KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** YYYY-MM-DD of a local date. */
export function localKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function isDayKey(value: string): boolean {
  const m = KEY_RE.exec(value);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]);
}

export function keyToDay(key: string): number {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number];
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
}

export function dayToKey(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

/** Local midnight of a day number. */
export function dayToLocalDate(day: number): Date {
  const utc = new Date(day * DAY_MS);
  return new Date(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate());
}

export function localDay(date: Date): number {
  return Math.round(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS);
}

/** Monday on or before the day. */
export function weekStart(day: number): number {
  const weekday = (new Date(day * DAY_MS).getUTCDay() + 6) % 7;
  return day - weekday;
}

/** 42 days (6 weeks, Monday first) covering the month of `day`. */
export function monthGrid(day: number): { first: number; days: number[]; month: number } {
  const d = new Date(day * DAY_MS);
  const monthFirst = Math.round(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / DAY_MS);
  const first = weekStart(monthFirst);
  return { first, days: Array.from({ length: 42 }, (_, i) => first + i), month: d.getUTCMonth() };
}

export function monthOf(day: number): number {
  return new Date(day * DAY_MS).getUTCMonth();
}

/** Same day of month in another month, clamped to its length. */
export function addMonths(day: number, months: number): number {
  const d = new Date(day * DAY_MS);
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1));
  const length = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  return Math.round(Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), Math.min(d.getUTCDate(), length)) / DAY_MS);
}

/** First and last day an event covers, inclusive. */
export function eventDays(event: Pick<CalendarEventItem, 'startsAt' | 'endsAt' | 'allDay'>): { first: number; last: number } {
  const start = new Date(event.startsAt);
  const end = new Date(event.endsAt);
  if (event.allDay) {
    const first = Math.round(start.getTime() / DAY_MS);
    return { first, last: Math.max(first, Math.round(end.getTime() / DAY_MS) - 1) };
  }
  const first = localDay(start);
  return { first, last: Math.max(first, localDay(new Date(end.getTime() - 1))) };
}

/** Moves an event by whole days, keeping its local clock times (DST-safe) or its floating dates. */
export function shiftByDays(event: Pick<CalendarEventItem, 'startsAt' | 'endsAt' | 'allDay'>, days: number): { startsAt: string; endsAt: string } {
  if (event.allDay) {
    return {
      startsAt: new Date(Date.parse(event.startsAt) + days * DAY_MS).toISOString(),
      endsAt: new Date(Date.parse(event.endsAt) + days * DAY_MS).toISOString(),
    };
  }
  const start = new Date(event.startsAt);
  const end = new Date(event.endsAt);
  start.setDate(start.getDate() + days);
  end.setDate(end.getDate() + days);
  return { startsAt: start.toISOString(), endsAt: end.toISOString() };
}

/** Minutes since local midnight of `day`, clamped to the day. */
export function minutesInDay(iso: string, day: number): number {
  const minutes = (Date.parse(iso) - dayToLocalDate(day).getTime()) / 60_000;
  return Math.min(1440, Math.max(0, minutes));
}

export interface RowSegment {
  event: CalendarEventItem;
  /** Column of the first covered day in the row (0–6). */
  col: number;
  span: number;
  lane: number;
  continuesBefore: boolean;
  continuesAfter: boolean;
}

function compareForLayout(a: CalendarEventItem, b: CalendarEventItem): number {
  const da = eventDays(a);
  const db = eventDays(b);
  return da.first - db.first || db.last - db.first - (da.last - da.first) || Number(b.allDay) - Number(a.allDay) || a.startsAt.localeCompare(b.startsAt) || a.id.localeCompare(b.id);
}

/**
 * Lays out events across one week row: each event gets the lowest free lane for all the days it covers.
 * Lanes beyond `maxLanes` are hidden and counted per day for a "+N more" link.
 */
export function layoutRow(events: CalendarEventItem[], rowStart: number, maxLanes: number, days = 7): { segments: RowSegment[]; hidden: number[] } {
  const rowEnd = rowStart + days - 1;
  const lanes: boolean[][] = [];
  const segments: RowSegment[] = [];
  const hidden = Array.from({ length: days }, () => 0);
  for (const event of [...events].sort(compareForLayout)) {
    const { first, last } = eventDays(event);
    if (last < rowStart || first > rowEnd) continue;
    const col = Math.max(first, rowStart) - rowStart;
    const end = Math.min(last, rowEnd) - rowStart;
    let lane = 0;
    while (lanes[lane]?.slice(col, end + 1).some(Boolean)) lane += 1;
    lanes[lane] ??= Array.from({ length: days }, () => false);
    for (let c = col; c <= end; c += 1) lanes[lane]![c] = true;
    if (lane >= maxLanes) {
      for (let c = col; c <= end; c += 1) hidden[c]! += 1;
      continue;
    }
    segments.push({ event, col, span: end - col + 1, lane, continuesBefore: first < rowStart, continuesAfter: last > rowEnd });
  }
  return { segments, hidden };
}

export interface TimedBlock {
  event: CalendarEventItem;
  top: number;
  height: number;
  /** Column within overlapping cluster and the cluster's width in columns. */
  column: number;
  columns: number;
}

/** Positions timed events in one day column (minutes from midnight), side by side when they overlap. */
export function layoutDay(events: CalendarEventItem[], day: number, minHeight = 20): TimedBlock[] {
  const items = events
    .filter((e) => !e.allDay)
    .map((event) => ({ event, top: minutesInDay(event.startsAt, day), bottom: minutesInDay(event.endsAt, day) }))
    .filter((i) => i.bottom > i.top || (i.top < 1440 && i.bottom === i.top))
    .sort((a, b) => a.top - b.top || b.bottom - a.bottom);

  const blocks: TimedBlock[] = [];
  let cluster: { item: (typeof items)[number]; column: number }[] = [];
  let clusterEnd = -1;
  const flush = () => {
    const columns = Math.max(1, ...cluster.map((c) => c.column + 1));
    for (const c of cluster) {
      blocks.push({ event: c.item.event, top: c.item.top, height: Math.max(minHeight, c.item.bottom - c.item.top), column: c.column, columns });
    }
    cluster = [];
  };
  for (const item of items) {
    if (item.top >= clusterEnd && cluster.length) flush();
    const ends: number[] = [];
    for (const c of cluster) ends[c.column] = Math.max(ends[c.column] ?? 0, c.item.top + Math.max(minHeight, c.item.bottom - c.item.top));
    let column = 0;
    while (ends[column] !== undefined && ends[column]! > item.top) column += 1;
    cluster.push({ item, column });
    clusterEnd = Math.max(clusterEnd, item.top + Math.max(minHeight, item.bottom - item.top));
  }
  if (cluster.length) flush();
  return blocks;
}

const dayLabel = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const timeLabel = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const shortDay = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const monthLabel = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });

export const formatDayLong = (day: number) => dayLabel.format(dayToLocalDate(day));
export const formatDayShort = (day: number) => shortDay.format(dayToLocalDate(day));
export const formatMonth = (day: number) => monthLabel.format(dayToLocalDate(day));
export const formatTime = (iso: string) => timeLabel.format(new Date(iso));
export const formatHour = (hour: number) => timeLabel.format(new Date(2000, 0, 1, hour));

/** Human description of when an event happens, in the viewer's zone (all-day dates are floating). */
export function describeEventTime(event: Pick<CalendarEventItem, 'startsAt' | 'endsAt' | 'allDay'>): string {
  const { first, last } = eventDays(event);
  if (event.allDay) return first === last ? `${formatDayLong(first)}, all day` : `${formatDayShort(first)} – ${formatDayShort(last)}, all day`;
  if (first === last) return `${formatDayLong(first)}, ${formatTime(event.startsAt)} – ${formatTime(event.endsAt)}`;
  return `${formatDayShort(first)} ${formatTime(event.startsAt)} – ${formatDayShort(last)} ${formatTime(event.endsAt)}`;
}

/** Local HH:mm of an instant. */
export function localTime(iso: string): string {
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
