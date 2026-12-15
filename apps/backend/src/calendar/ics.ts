/**
 * Minimal RFC 5545 writer for a single VEVENT. Lines end in CRLF and are folded at 75 octets without splitting
 * UTF-8 sequences; TEXT values and parameter values are escaped as the RFC requires.
 */

export interface IcsPerson {
  name: string;
  email: string;
}

export interface IcsEvent {
  uid: string;
  title: string;
  description: string | null;
  location: string | null;
  startsAt: Date;
  endsAt: Date;
  allDay: boolean;
  visibility: 'PRIVATE' | 'ATTENDEES' | 'WORKSPACE';
  organizer: IcsPerson;
  attendees: (IcsPerson & { response: 'PENDING' | 'ACCEPTED' | 'TENTATIVE' | 'DECLINED' })[];
  url?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const PARTSTAT = { PENDING: 'NEEDS-ACTION', ACCEPTED: 'ACCEPTED', TENTATIVE: 'TENTATIVE', DECLINED: 'DECLINED' } as const;
const CLASS = { PRIVATE: 'PRIVATE', ATTENDEES: 'CONFIDENTIAL', WORKSPACE: 'PUBLIC' } as const;

const isControl = (char: string) => {
  const code = char.charCodeAt(0);
  return code < 32 || code === 127;
};

/** Escapes a TEXT value (RFC 5545 §3.3.11): backslash, semicolon, comma and newlines. Strips other control characters. */
export function escapeText(value: string): string {
  return value
    .replace(/\r\n?/g, '\n')
    .split('')
    .filter((char) => char === '\n' || !isControl(char))
    .join('')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\n/g, '\\n');
}

/** Parameter values cannot contain DQUOTE or control characters; quote them when they contain `:;,`. */
export function paramValue(value: string): string {
  const clean = value
    .split('')
    .filter((char) => char !== '"' && !isControl(char))
    .join('');
  return /[:;,]/.test(clean) ? `"${clean}"` : clean;
}

/** Folds a content line to at most 75 octets per physical line, continuing with CRLF + a space. */
export function foldLine(line: string): string {
  const out: string[] = [];
  let current = '';
  let octets = 0;
  for (const char of line) {
    const size = Buffer.byteLength(char, 'utf8');
    const limit = out.length === 0 ? 75 : 74; // continuation lines spend one octet on the leading space
    if (octets + size > limit) {
      out.push(current);
      current = '';
      octets = 0;
    }
    current += char;
    octets += size;
  }
  out.push(current);
  return out.join('\r\n ');
}

const pad = (n: number) => String(n).padStart(2, '0');

/** UTC DATE-TIME form, e.g. 20261215T093000Z. */
export function formatDateTime(date: Date): string {
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;
}

/** DATE form, e.g. 20261215. */
export function formatDate(date: Date): string {
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}`;
}

const mailto = (email: string) => `mailto:${email.replace(/[\s"]/g, '')}`;

export function buildIcs(event: IcsEvent, now = new Date()): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Crimson Oath//Calendar//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${event.uid}`,
    `DTSTAMP:${formatDateTime(now)}`,
    event.allDay ? `DTSTART;VALUE=DATE:${formatDate(event.startsAt)}` : `DTSTART:${formatDateTime(event.startsAt)}`,
    event.allDay ? `DTEND;VALUE=DATE:${formatDate(event.endsAt)}` : `DTEND:${formatDateTime(event.endsAt)}`,
    `SUMMARY:${escapeText(event.title)}`,
  ];
  if (event.description) lines.push(`DESCRIPTION:${escapeText(event.description)}`);
  if (event.location) lines.push(`LOCATION:${escapeText(event.location)}`);
  if (event.url) lines.push(`URL:${event.url}`);
  lines.push(`ORGANIZER;CN=${paramValue(event.organizer.name)}:${mailto(event.organizer.email)}`);
  for (const a of event.attendees) {
    lines.push(`ATTENDEE;CN=${paramValue(a.name)};ROLE=REQ-PARTICIPANT;PARTSTAT=${PARTSTAT[a.response]}:${mailto(a.email)}`);
  }
  lines.push(
    `CLASS:${CLASS[event.visibility]}`,
    'STATUS:CONFIRMED',
    'TRANSP:OPAQUE',
    `CREATED:${formatDateTime(event.createdAt)}`,
    `LAST-MODIFIED:${formatDateTime(event.updatedAt)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  );
  return lines.map(foldLine).join('\r\n') + '\r\n';
}
