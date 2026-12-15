'use client';

import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/cn';

const DURATION_MS = 1100;

/** Exponential ease-out: quick at first, then settling on the final figure like a blade sliding home. */
const easeOutExpo = (t: number) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t));

interface Parsed {
  prefix: string;
  value: number;
  suffix: string;
  decimals: number;
  grouping: boolean;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function separators() {
  const parts = new Intl.NumberFormat().formatToParts(12345.6);
  return {
    group: parts.find((p) => p.type === 'group')?.value ?? ',',
    decimal: parts.find((p) => p.type === 'decimal')?.value ?? '.',
  };
}

/** Splits formatted text such as "1,204", "38.5 MB" or "2.1%" into its number and the text around it. */
export function parseFormatted(text: string): Parsed | null {
  const { group, decimal } = separators();
  // A group separator may be a (narrow) no-break space; accept a plain space too.
  const groupClass = `${escape(group)}${/\s/.test(group) ? ' ' : ''}`;
  const match = new RegExp(`-?\\d(?:[\\d${groupClass}]*\\d)?(?:${escape(decimal)}\\d+)?`).exec(text);
  if (!match) return null;
  const raw = match[0];
  const [whole = '', fraction = ''] = raw.split(decimal);
  const value = Number(`${whole.replace(/[^\d-]/g, '')}${fraction ? `.${fraction}` : ''}`);
  if (!Number.isFinite(value)) return null;
  return {
    prefix: text.slice(0, match.index),
    value,
    suffix: text.slice(match.index + raw.length),
    decimals: fraction.length,
    grouping: /\D/.test(whole.replace(/^-/, '')),
  };
}

function prefersStill(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Counts a figure up from zero when it first appears, and from the old figure to the new one when it changes
 * (flashing briefly so the change is noticed). It works on already-formatted text, so callers keep their own
 * formatting: the number inside is animated and the rest ("MB", "%", "ms") stays put. Text with no number renders
 * as is. Reduced-motion users, and environments without matchMedia such as tests, see the final value at once.
 */
export function CountUp({ value, className }: { value: string | number; className?: string }) {
  const text = typeof value === 'number' ? new Intl.NumberFormat().format(value) : value;
  const target = parseFormatted(text);
  const targetValue = target?.value;

  // Start at zero in the browser so the first paint doesn't show the final figure before counting up.
  const [shown, setShown] = useState<number | null>(() => (targetValue !== undefined && !prefersStill() ? 0 : null));
  const [flash, setFlash] = useState(0);
  const current = useRef<number | null>(null);

  useEffect(() => {
    if (targetValue === undefined || prefersStill()) {
      current.current = targetValue ?? null;
      return;
    }
    const isUpdate = current.current !== null;
    const start = current.current ?? 0;
    let frame = 0;
    let began = 0;
    const tick = (now: number) => {
      if (!began) {
        began = now;
        if (isUpdate && start !== targetValue) setFlash((n) => n + 1);
      }
      const t = Math.min(1, (now - began) / DURATION_MS);
      const next = t >= 1 ? targetValue : start + (targetValue - start) * easeOutExpo(t);
      current.current = next;
      setShown(t >= 1 ? null : next);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [targetValue]);

  const classes = cn('tabular', flash > 0 && 'inline-block animate-count-flash', className);

  if (!target || shown === null) {
    return (
      <span key={flash} className={classes} suppressHydrationWarning>
        {text}
      </span>
    );
  }

  const formatted = new Intl.NumberFormat(undefined, {
    minimumFractionDigits: target.decimals,
    maximumFractionDigits: target.decimals,
    useGrouping: target.grouping,
  }).format(target.decimals ? shown : Math.round(shown));

  return (
    <span key={flash} className={classes} suppressHydrationWarning>
      <span className="sr-only">{text}</span>
      <span aria-hidden suppressHydrationWarning>
        {target.prefix}
        {formatted}
        {target.suffix}
      </span>
    </span>
  );
}
