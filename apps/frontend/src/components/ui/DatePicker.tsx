'use client';

import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type InputHTMLAttributes,
  type KeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/cn';
import { fieldClasses } from './field-styles';

const PANEL_WIDTH = 312; // w-[19.5rem]
const PANEL_HEIGHT = 400; // generous: six week rows plus header and footer
const GAP = 8;

/**
 * Where the floating panel goes: under the field, or above it when there isn't room below, right-aligned with the
 * field and kept on screen. Fixed positioning, so scrolling containers and clipped cards can't cut it off.
 */
function placePanel(anchor: HTMLElement): CSSProperties {
  const rect = anchor.getBoundingClientRect();
  const left = Math.max(
    GAP,
    Math.min(rect.right - PANEL_WIDTH, window.innerWidth - PANEL_WIDTH - GAP),
  );
  const below = window.innerHeight - rect.bottom;
  return below >= PANEL_HEIGHT || below >= rect.top
    ? { position: 'fixed', left, top: rect.bottom + GAP }
    : { position: 'fixed', left, bottom: window.innerHeight - rect.top + GAP };
}

export interface DatePickerProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  invalid?: boolean;
  /** Date and time (datetime-local); picking a day keeps the typed time. */
  withTime?: boolean;
}

/* Dates are handled as YYYY-MM-DD keys and UTC arithmetic, so no time zone can shift a day. */
const pad = (n: number) => String(n).padStart(2, '0');
const keyOf = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
const parts = (key: string) => ({
  y: Number(key.slice(0, 4)),
  m: Number(key.slice(5, 7)),
  d: Number(key.slice(8, 10)),
});
const isKey = (value: string | undefined): value is string =>
  Boolean(value && /^\d{4}-\d{2}-\d{2}/.test(value));
const fromUtc = (t: number) => {
  const date = new Date(t);
  return keyOf(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
};
const addDays = (key: string, n: number) => {
  const { y, m, d } = parts(key);
  return fromUtc(Date.UTC(y, m - 1, d + n));
};
const addMonths = (key: string, n: number) => {
  const { y, m, d } = parts(key);
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  return fromUtc(Date.UTC(y, m - 1 + n, Math.min(d, last)));
};
const weekdayMon0 = (key: string) => {
  const { y, m, d } = parts(key);
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
};
const todayKey = () => {
  const now = new Date();
  return keyOf(now.getFullYear(), now.getMonth() + 1, now.getDate());
};

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const KANJI_MONTHS = [
  '一月',
  '二月',
  '三月',
  '四月',
  '五月',
  '六月',
  '七月',
  '八月',
  '九月',
  '十月',
  '十一月',
  '十二月',
];
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const fullDate = new Intl.DateTimeFormat(undefined, {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
const describe = (key: string) => {
  const { y, m, d } = parts(key);
  return fullDate.format(new Date(Date.UTC(y, m - 1, d)));
};

/** Writes a value the way typing would, so React and react-hook-form see an ordinary change event. */
function setNativeValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

/**
 * Date field: the native input stays for typing (keyboard, screen readers, forms and tests keep working), while the
 * browser's plain calendar is replaced by a themed one.
 */
export const DatePicker = forwardRef<HTMLInputElement, DatePickerProps>(function DatePicker(
  { invalid, className, withTime = false, disabled, ...props },
  ref,
) {
  const input = useRef<HTMLInputElement | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<CSSProperties>({});
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [initial, setInitial] = useState('');
  const panelId = useId();

  const setRefs = useCallback(
    (el: HTMLInputElement | null) => {
      input.current = el;
      if (typeof ref === 'function') ref(el);
      else if (ref) ref.current = el;
    },
    [ref],
  );

  const close = useCallback((focusTrigger: boolean) => {
    setOpen(false);
    if (focusTrigger) trigger.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!root.current?.contains(target) && !panel.current?.contains(target)) setOpen(false);
    };
    // Follow the field while anything scrolls or the window resizes.
    const follow = () => {
      if (root.current) setPlace(placePanel(root.current));
    };
    document.addEventListener('pointerdown', onPointer);
    window.addEventListener('scroll', follow, true);
    window.addEventListener('resize', follow);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('scroll', follow, true);
      window.removeEventListener('resize', follow);
    };
  }, [open]);

  const toggle = () => {
    if (open) return close(false);
    setInitial(input.current?.value ?? '');
    if (root.current) {
      setPlace(placePanel(root.current));
      // Inside a modal <dialog> everything outside it is inert, so the panel lives in the dialog; elsewhere, the body.
      setHost(root.current.closest('dialog') ?? document.body);
    }
    setOpen(true);
  };

  const pick = (key: string) => {
    const el = input.current;
    if (!el) return;
    const time = el.value.slice(11, 16) || '09:00';
    setNativeValue(el, key && withTime ? `${key}T${time}` : key);
    close(false);
    el.focus();
  };

  return (
    <div ref={root} className="relative">
      <input
        ref={setRefs}
        type={withTime ? 'datetime-local' : 'date'}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        className={fieldClasses(
          invalid,
          cn('tabular h-10 pr-11 [&::-webkit-calendar-picker-indicator]:hidden', className),
        )}
        {...props}
      />
      <button
        ref={trigger}
        type="button"
        disabled={disabled}
        onClick={toggle}
        aria-label={withTime ? 'Choose date and time' : 'Choose date'}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        className={cn(
          'absolute top-1/2 right-1.5 flex size-7 -translate-y-1/2 items-center justify-center rounded-sm transition-colors',
          open
            ? 'blade-sm bg-accent-gradient text-white shadow-glow'
            : 'text-ink-3 hover:bg-accent-soft hover:text-accent-text',
        )}
      >
        <CalendarDays className="size-4" aria-hidden />
      </button>
      {open &&
        host &&
        createPortal(
          <CalendarPanel
            ref={panel}
            style={place}
            id={panelId}
            value={isKey(initial) ? initial.slice(0, 10) : ''}
            min={
              isKey(props.min as string | undefined) ? String(props.min).slice(0, 10) : undefined
            }
            max={
              isKey(props.max as string | undefined) ? String(props.max).slice(0, 10) : undefined
            }
            onPick={pick}
            onClose={() => close(true)}
          />,
          host,
        )}
    </div>
  );
});

function CalendarPanel({
  ref,
  style,
  id,
  value,
  min,
  max,
  onPick,
  onClose,
}: {
  ref: React.Ref<HTMLDivElement>;
  style: CSSProperties;
  id: string;
  value: string;
  min?: string;
  max?: string;
  onPick: (key: string) => void;
  onClose: () => void;
}) {
  const today = todayKey();
  const [focusKey, setFocusKey] = useState(value || today);
  const grid = useRef<HTMLDivElement>(null);
  const { y, m } = parts(focusKey);
  const first = keyOf(y, m, 1);
  const start = addDays(first, -weekdayMon0(first));
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const outOfRange = (key: string) => Boolean((min && key < min) || (max && key > max));
  const titleId = `${id}-title`;

  // Keep keyboard focus on the active day as it moves (also when it crosses into another month).
  useEffect(() => {
    grid.current?.querySelector<HTMLButtonElement>(`[data-key="${focusKey}"]`)?.focus();
  }, [focusKey]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const moves: Record<string, () => string> = {
      ArrowLeft: () => addDays(focusKey, -1),
      ArrowRight: () => addDays(focusKey, 1),
      ArrowUp: () => addDays(focusKey, -7),
      ArrowDown: () => addDays(focusKey, 7),
      Home: () => addDays(focusKey, -weekdayMon0(focusKey)),
      End: () => addDays(focusKey, 6 - weekdayMon0(focusKey)),
      PageUp: () => addMonths(focusKey, e.shiftKey ? -12 : -1),
      PageDown: () => addMonths(focusKey, e.shiftKey ? 12 : 1),
    };
    const move = moves[e.key];
    if (move) {
      e.preventDefault();
      setFocusKey(move());
    }
  };

  return (
    <div
      ref={ref}
      style={style}
      id={id}
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          // Close only the calendar, not a dialog it sits in.
          e.preventDefault();
          e.stopPropagation();
          onClose();
        }
      }}
      className="glow-frame blade animate-pop z-50 w-[19.5rem] overflow-hidden border border-line-strong bg-surface-solid p-3 shadow-pop"
    >
      <span
        aria-hidden
        lang="ja"
        className="pointer-events-none absolute -top-2 right-2 font-kanji text-6xl font-black text-accent/10 select-none"
      >
        {KANJI_MONTHS.at(m - 1)}
      </span>
      <div className="relative mb-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setFocusKey(addMonths(focusKey, -1))}
          aria-label="Previous month"
          className="flex size-8 items-center justify-center rounded-sm text-ink-2 hover:bg-accent-soft hover:text-accent-text"
        >
          <ChevronLeft className="size-4" aria-hidden />
        </button>
        <p
          id={titleId}
          aria-live="polite"
          className="font-display text-lg font-bold tracking-[0.08em] text-ink uppercase"
        >
          {MONTHS.at(m - 1)} <span className="text-accent-text">{y}</span>
        </p>
        <button
          type="button"
          onClick={() => setFocusKey(addMonths(focusKey, 1))}
          aria-label="Next month"
          className="flex size-8 items-center justify-center rounded-sm text-ink-2 hover:bg-accent-soft hover:text-accent-text"
        >
          <ChevronRight className="size-4" aria-hidden />
        </button>
      </div>
      <div
        className="relative mb-1 h-px bg-gradient-to-r from-transparent via-accent/60 to-transparent"
        aria-hidden
      />

      <div
        ref={grid}
        role="grid"
        aria-labelledby={titleId}
        onKeyDown={onKeyDown}
        className="relative"
      >
        <div role="row" className="grid grid-cols-7">
          {WEEKDAYS.map((w, i) => (
            <span
              key={w}
              role="columnheader"
              aria-label={w}
              className={cn(
                'py-1.5 text-center text-[10.5px] font-semibold tracking-[0.14em] uppercase',
                i > 4 ? 'text-accent-text' : 'text-ink-3',
              )}
            >
              {w.slice(0, 2)}
            </span>
          ))}
        </div>
        {Array.from({ length: 6 }, (_, row) => (
          <div key={row} role="row" className="grid grid-cols-7 gap-0.5">
            {days.slice(row * 7, row * 7 + 7).map((key) => {
              const inMonth = parts(key).m === m;
              const selected = key === value;
              const isToday = key === today;
              const blocked = outOfRange(key);
              return (
                <div key={key} role="gridcell" aria-selected={selected}>
                  <button
                    type="button"
                    data-key={key}
                    tabIndex={key === focusKey ? 0 : -1}
                    disabled={blocked}
                    onClick={() => onPick(key)}
                    aria-label={`${describe(key)}${isToday ? ', today' : ''}`}
                    aria-current={isToday ? 'date' : undefined}
                    className={cn(
                      'tabular relative flex h-9 w-full items-center justify-center rounded-sm text-sm transition-colors focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-focus focus-visible:outline-none',
                      selected
                        ? 'blade-sm bg-accent-gradient font-bold text-white shadow-glow'
                        : cn(
                            inMonth ? 'text-ink' : 'text-ink-3/60',
                            !blocked && 'hover:bg-accent-soft hover:text-accent-text',
                          ),
                      isToday &&
                        !selected &&
                        'font-bold text-accent-text ring-1 ring-accent/70 ring-inset',
                      blocked && 'opacity-35',
                    )}
                  >
                    {parts(key).d}
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <div className="relative mt-3 flex items-center justify-between border-t border-line pt-2.5">
        <button
          type="button"
          onClick={() => onPick('')}
          className="rounded-sm px-2 py-1 text-xs font-semibold tracking-wider text-ink-3 uppercase hover:bg-sunken hover:text-ink"
        >
          Clear
        </button>
        <button
          type="button"
          disabled={outOfRange(today)}
          onClick={() => onPick(today)}
          className="blade-sm bg-accent-soft px-3 py-1 text-xs font-semibold tracking-wider text-accent-text uppercase hover:bg-accent hover:text-white disabled:opacity-40"
        >
          ⚔ Today
        </button>
      </div>
    </div>
  );
}
