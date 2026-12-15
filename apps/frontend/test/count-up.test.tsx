import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CountUp, parseFormatted } from '@/components/ui/CountUp';

const motionOK = () =>
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }));

describe('CountUp', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('splits formatted figures into number and surrounding text', () => {
    expect(parseFormatted('1,204')).toMatchObject({ value: 1204, decimals: 0, grouping: true, prefix: '', suffix: '' });
    expect(parseFormatted('38.5 MB')).toMatchObject({ value: 38.5, decimals: 1, suffix: ' MB' });
    expect(parseFormatted('2.15%')).toMatchObject({ value: 2.15, decimals: 2, suffix: '%' });
    expect(parseFormatted('—')).toBeNull();
  });

  it('shows the final value at once when motion is unavailable or reduced', () => {
    render(<CountUp value="1,204" />);
    expect(screen.getByText('1,204')).toBeInTheDocument();
  });

  it('counts up from zero and lands on the exact formatted text', () => {
    motionOK();
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    const { container } = render(<CountUp value="38.5 MB" />);
    expect(container.textContent).toContain('0.0 MB');
    // The accessible text is the real value throughout.
    expect(screen.getByText('38.5 MB', { selector: '.sr-only' })).toBeInTheDocument();

    act(() => vi.advanceTimersByTime(300));
    const mid = Number(/([\d.]+) MB/.exec(container.querySelector('[aria-hidden]')?.textContent ?? '')?.[1]);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(38.5);

    act(() => vi.advanceTimersByTime(1200));
    expect(container.textContent).toBe('38.5 MB');
  });
});
