import { buildIcs, escapeText, foldLine, formatDate, formatDateTime, paramValue, type IcsEvent } from './ics';

const base: IcsEvent = {
  uid: 'abc@vellum',
  title: 'Planning; Q1, part 2',
  description: 'Line one\nLine two \\ done',
  location: 'Room 4, Tower; Floor 2',
  startsAt: new Date('2026-12-15T09:30:00Z'),
  endsAt: new Date('2026-12-15T10:45:00Z'),
  allDay: false,
  visibility: 'ATTENDEES',
  organizer: { name: 'Olive Owner', email: 'olive@vellum.test' },
  attendees: [
    { name: 'Ada, the Analyst', email: 'ada@vellum.test', response: 'ACCEPTED' },
    { name: 'Bo "Quoted" Lee', email: 'bo@vellum.test', response: 'PENDING' },
  ],
  url: 'http://localhost:3000/calendar?event=abc',
  createdAt: new Date('2026-12-01T08:00:00Z'),
  updatedAt: new Date('2026-12-02T08:00:00Z'),
};

describe('escapeText', () => {
  it('escapes backslashes, semicolons, commas and newlines', () => {
    expect(escapeText('a\\b;c,d\ne\r\nf\rg')).toBe('a\\\\b\\;c\\,d\\ne\\nf\\ng');
  });

  it('drops other control characters', () => {
    expect(escapeText('bell\u0007 tab\tend')).toBe('bell tabend');
  });
});

describe('paramValue', () => {
  it('quotes values with separators and strips quotes', () => {
    expect(paramValue('Ada, the Analyst')).toBe('"Ada, the Analyst"');
    expect(paramValue('Bo "Quoted" Lee')).toBe('Bo Quoted Lee');
    expect(paramValue('Plain')).toBe('Plain');
  });
});

describe('foldLine', () => {
  it('folds at 75 octets with CRLF and a space', () => {
    const folded = foldLine(`SUMMARY:${'x'.repeat(200)}`);
    const parts = folded.split('\r\n');
    expect(parts.length).toBeGreaterThan(1);
    expect(Buffer.byteLength(parts[0] ?? '')).toBe(75);
    for (const part of parts.slice(1)) {
      expect(part.startsWith(' ')).toBe(true);
      expect(Buffer.byteLength(part)).toBeLessThanOrEqual(75);
    }
    expect(parts.map((p, i) => (i === 0 ? p : p.slice(1))).join('')).toBe(`SUMMARY:${'x'.repeat(200)}`);
  });

  it('never splits a multi-byte character', () => {
    const line = `SUMMARY:${'桜'.repeat(60)}`;
    const parts = foldLine(line).split('\r\n');
    for (const part of parts) expect(Buffer.byteLength(part)).toBeLessThanOrEqual(75);
    expect(parts.map((p, i) => (i === 0 ? p : p.slice(1))).join('')).toBe(line);
  });
});

describe('buildIcs', () => {
  const now = new Date('2026-12-15T12:00:00Z');

  it('formats dates', () => {
    expect(formatDateTime(new Date('2026-01-02T03:04:05Z'))).toBe('20260102T030405Z');
    expect(formatDate(new Date('2026-01-02T00:00:00Z'))).toBe('20260102');
  });

  it('writes a complete VEVENT with CRLF line endings', () => {
    const ics = buildIcs(base, now);
    expect(ics.endsWith('\r\n')).toBe(true);
    expect(ics.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
    const lines = ics.split('\r\n');
    expect(lines.slice(0, 6)).toEqual(['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Crimson Oath//Calendar//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT']);
    expect(lines).toEqual(
      expect.arrayContaining([
        'UID:abc@vellum',
        'DTSTAMP:20261215T120000Z',
        'DTSTART:20261215T093000Z',
        'DTEND:20261215T104500Z',
        'SUMMARY:Planning\\; Q1\\, part 2',
        'DESCRIPTION:Line one\\nLine two \\\\ done',
        'LOCATION:Room 4\\, Tower\\; Floor 2',
        'ORGANIZER;CN=Olive Owner:mailto:olive@vellum.test',
        'CLASS:CONFIDENTIAL',
        'END:VEVENT',
        'END:VCALENDAR',
      ]),
    );
    const unfolded = ics.replace(/\r\n /g, '');
    expect(unfolded).toContain('ATTENDEE;CN="Ada, the Analyst";ROLE=REQ-PARTICIPANT;PARTSTAT=ACCEPTED:mailto:ada@vellum.test');
    expect(unfolded).toContain('ATTENDEE;CN=Bo Quoted Lee;ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION:mailto:bo@vellum.test');
    for (const line of lines) expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
  });

  it('uses DATE values for all-day events and omits empty fields', () => {
    const ics = buildIcs(
      { ...base, allDay: true, startsAt: new Date('2026-12-24T00:00:00Z'), endsAt: new Date('2026-12-26T00:00:00Z'), description: null, location: null, attendees: [], visibility: 'WORKSPACE' },
      now,
    );
    expect(ics).toContain('DTSTART;VALUE=DATE:20261224\r\n');
    expect(ics).toContain('DTEND;VALUE=DATE:20261226\r\n');
    expect(ics).toContain('CLASS:PUBLIC\r\n');
    expect(ics).not.toContain('DESCRIPTION');
    expect(ics).not.toContain('LOCATION');
    expect(ics).not.toContain('ATTENDEE');
  });
});
