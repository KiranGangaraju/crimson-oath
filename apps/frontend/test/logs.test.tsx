import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { ApiLogStats } from '@vellum/shared';
import { DurationBar, EncryptedMark, formatMs, formatPercent, MethodBadge, StatusPill } from '@/features/logs/LogBadges';
import { niceMax, RequestsOverTimeChart, SlowRoutesTable } from '@/features/logs/LogCharts';

const stats: ApiLogStats = {
  range: '7d',
  bucket: 'day',
  from: '2026-03-04T00:00:00.000Z',
  to: '2026-03-10T12:00:00.000Z',
  total: 30,
  clientErrors: 3,
  serverErrors: 1,
  clientErrorRate: 0.1,
  serverErrorRate: 1 / 30,
  encryptedShare: 0.5,
  latency: { p50: 4, p95: 40, p99: 90 },
  byStatusClass: [
    { statusClass: '2xx', count: 26 },
    { statusClass: '3xx', count: 0 },
    { statusClass: '4xx', count: 3 },
    { statusClass: '5xx', count: 1 },
  ],
  byMethod: [{ method: 'GET', count: 30 }],
  topRoutes: [
    { method: 'GET', route: '/api/v1/documents', count: 20, errors: 0, p95: 12 },
    { method: 'POST', route: '/api/v1/documents', count: 10, errors: 1, p95: 140 },
  ],
  series: Array.from({ length: 7 }, (_, i) => ({ bucket: new Date(Date.UTC(2026, 2, 4 + i)).toISOString(), total: i * 2, errors: i % 2 })),
};

describe('log badges', () => {
  it('labels status codes and methods with text, not colour alone', () => {
    render(
      <>
        <StatusPill status={503} />
        <MethodBadge method="DELETE" />
        <EncryptedMark encrypted />
      </>,
    );
    expect(screen.getByText('503')).toHaveAttribute('title', 'Server error');
    expect(screen.getByText('DELETE')).toBeInTheDocument();
    expect(screen.getByText('Encrypted')).toBeInTheDocument();
  });

  it('flags durations above the p95', () => {
    const { rerender } = render(<DurationBar ms={120} p95={40} />);
    expect(screen.getByText('(slower than p95)')).toBeInTheDocument();
    rerender(<DurationBar ms={10} p95={40} />);
    expect(screen.queryByText('(slower than p95)')).not.toBeInTheDocument();
  });

  it('formats milliseconds, percentages and axis bounds', () => {
    expect(formatMs(4.25)).toBe('4.3 ms');
    expect(formatMs(250)).toBe('250 ms');
    expect(formatMs(1500)).toBe('1.50 s');
    expect(formatPercent(0)).toBe('0%');
    expect(formatPercent(0.005)).toBe('0.50%');
    expect(formatPercent(0.25)).toBe('25%');
    expect(niceMax(3)).toBe(4);
    expect(niceMax(13)).toBe(20);
    expect(niceMax(450)).toBe(500);
  });
});

describe('log charts', () => {
  it('shows a legend, a hover tooltip and a table view', () => {
    render(<RequestsOverTimeChart stats={stats} />);
    expect(screen.getByRole('list', { name: 'Legend' })).toHaveTextContent('All requests');
    const buckets = within(screen.getByRole('list', { name: 'Requests over time' })).getAllByRole('listitem');
    expect(buckets).toHaveLength(7);
    fireEvent.mouseEnter(buckets[3]!);
    expect(screen.getByRole('tooltip')).toHaveTextContent('6');
    fireEvent.click(screen.getByRole('button', { name: 'View as table' }));
    expect(screen.getAllByRole('row')).toHaveLength(8);
  });

  it('ranks the busiest routes by p95', () => {
    render(<SlowRoutesTable stats={stats} />);
    const rows = screen.getAllByRole('row').slice(1);
    expect(rows[0]).toHaveTextContent('POST');
    expect(rows[0]).toHaveTextContent('140 ms');
  });
});
