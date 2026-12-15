import { statusClassOf, statusClassRange } from '@vellum/shared';
import { csvCell, parseRetentionDays, requestPath, roundMs, shouldSkipRequest, statsWindow, toCsv, zeroFill } from './api-logs.utils';

describe('api-logs utils', () => {
  describe('shouldSkipRequest', () => {
    it.each([
      ['OPTIONS', '/api/v1/documents'],
      ['GET', '/api/v1/health'],
      ['GET', '/api/v1/health/ready'],
      ['POST', '/api/v1/health'],
      ['GET', '/api/docs'],
      ['GET', '/api/docs/openapi.json'],
      ['GET', '/api/v1/logs/requests'],
      ['GET', '/api/v1/logs/requests/stats'],
      ['get', '/API/V1/LOGS/'],
    ])('skips %s %s', (method, path) => {
      expect(shouldSkipRequest(method, path)).toBe(true);
    });

    it.each([
      ['GET', '/api/v1/documents'],
      ['PUT', '/api/v1/logs/settings'],
      ['DELETE', '/api/v1/logs/requests'],
      ['GET', '/api/v1/logsearch'],
      ['GET', '/api/v1/healthy-things'],
      ['POST', '/api/v1/auth/login'],
    ])('records %s %s', (method, path) => {
      expect(shouldSkipRequest(method, path)).toBe(false);
    });
  });

  it('strips query strings and fragments and caps the path length', () => {
    expect(requestPath('/api/v1/documents?search=secret&token=abc')).toBe('/api/v1/documents');
    expect(requestPath('/api/v1/a#frag')).toBe('/api/v1/a');
    expect(requestPath('')).toBe('/');
    expect(requestPath(`/${'x'.repeat(400)}?q=1`)).toHaveLength(300);
  });

  it('maps statuses to classes and classes to ranges', () => {
    expect([200, 204, 301, 304, 400, 404, 499, 500, 503].map(statusClassOf)).toEqual(['2xx', '2xx', '3xx', '3xx', '4xx', '4xx', '4xx', '5xx', '5xx']);
    expect(statusClassRange('4xx')).toEqual({ gte: 400, lt: 500 });
    expect(statusClassRange('2xx')).toEqual({ gte: 200, lt: 300 });
  });

  it('validates the stored retention period', () => {
    expect(parseRetentionDays(90)).toBe(90);
    expect(parseRetentionDays('7')).toBe(7);
    expect(parseRetentionDays(undefined)).toBe(30);
    expect(parseRetentionDays(0)).toBe(30);
    expect(parseRetentionDays(366)).toBe(30);
    expect(parseRetentionDays(1.5)).toBe(30);
    expect(parseRetentionDays({ days: 5 })).toBe(30);
  });

  describe('time buckets', () => {
    const now = new Date('2026-03-10T15:42:10.000Z');

    it('builds 24 hourly buckets ending with the current hour', () => {
      const w = statsWindow('24h', now);
      expect(w.unit).toBe('hour');
      expect(w.buckets).toHaveLength(24);
      expect(w.buckets[0]).toBe('2026-03-09T16:00:00.000Z');
      expect(w.buckets.at(-1)).toBe('2026-03-10T15:00:00.000Z');
      expect(w.from.toISOString()).toBe(w.buckets[0]);
    });

    it('builds daily buckets for 7d and 30d', () => {
      const week = statsWindow('7d', now);
      expect(week.unit).toBe('day');
      expect(week.buckets).toHaveLength(7);
      expect(week.buckets[0]).toBe('2026-03-04T00:00:00.000Z');
      expect(week.buckets.at(-1)).toBe('2026-03-10T00:00:00.000Z');
      expect(statsWindow('30d', now).buckets).toHaveLength(30);
    });

    it('zero-fills missing buckets and ignores rows outside the window', () => {
      const { buckets } = statsWindow('7d', now);
      const series = zeroFill(buckets, [
        { bucket: '2026-03-05T00:00:00.000Z', total: 12, errors: 2 },
        { bucket: '2026-03-10T00:00:00.000Z', total: 3, errors: 0 },
        { bucket: '2026-01-01T00:00:00.000Z', total: 99, errors: 9 },
      ]);
      expect(series).toHaveLength(7);
      expect(series.map((p) => p.total)).toEqual([0, 12, 0, 0, 0, 0, 3]);
      expect(series.map((p) => p.errors)).toEqual([0, 2, 0, 0, 0, 0, 0]);
      expect(series[1]).toEqual({ bucket: '2026-03-05T00:00:00.000Z', total: 12, errors: 2 });
    });
  });

  it('rounds latencies and treats null as zero', () => {
    expect(roundMs(12.3456)).toBe(12.3);
    expect(roundMs(null)).toBe(0);
    expect(roundMs('4.06')).toBe(4.1);
  });

  describe('CSV', () => {
    it('escapes quotes, commas and line breaks', () => {
      expect(csvCell('plain')).toBe('plain');
      expect(csvCell('a,b')).toBe('"a,b"');
      expect(csvCell('say "hi"')).toBe('"say ""hi"""');
      expect(csvCell('line\nbreak')).toBe('"line\nbreak"');
      expect(csvCell(null)).toBe('');
      expect(csvCell(undefined)).toBe('');
      expect(csvCell(42)).toBe('42');
      expect(csvCell({ a: 1 })).toBe('"{""a"":1}"');
    });

    it('neutralises formula injection', () => {
      expect(csvCell('=HYPERLINK("http://evil","x")')).toBe(`"'=HYPERLINK(""http://evil"",""x"")"`);
      expect(csvCell('+1+1')).toBe("'+1+1");
      expect(csvCell('-2+3')).toBe("'-2+3");
      expect(csvCell('@SUM(A1)')).toBe("'@SUM(A1)");
      expect(csvCell('\tcmd')).toBe("'\tcmd");
      expect(csvCell('a=b')).toBe('a=b');
    });

    it('joins rows with CRLF and a trailing newline', () => {
      expect(toCsv(['A', 'B'], [['1', '=x'], [null, 'y,z']])).toBe(`A,B\r\n1,'=x\r\n,"y,z"\r\n`);
    });
  });
});
