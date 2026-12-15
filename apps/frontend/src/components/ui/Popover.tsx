'use client';

import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface PopoverProps {
  /** Content of the trigger button. */
  trigger: ReactNode;
  /** Accessible name of the trigger button. */
  triggerLabel: string;
  triggerClassName?: string;
  children: ReactNode;
  align?: 'start' | 'end';
  className?: string;
  role?: 'dialog' | 'menu';
  label?: string;
}

const PopoverCloseContext = createContext<() => void>(() => undefined);

/** Closes the nearest popover and returns focus to its trigger. */
export const usePopoverClose = () => useContext(PopoverCloseContext);

/** Anchored floating panel that closes on outside click, Escape, and returns focus to its trigger. */
export function Popover({ trigger, triggerLabel, triggerClassName, children, align = 'start', className, role = 'dialog', label }: PopoverProps) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const triggerEl = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => {
    setOpen(false);
    triggerEl.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, close]);

  return (
    <div ref={root} className="relative inline-flex">
      <button
        ref={triggerEl}
        type="button"
        aria-haspopup={role === 'menu' ? 'menu' : 'dialog'}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={triggerLabel}
        onClick={() => setOpen((o) => !o)}
        className={triggerClassName}
      >
        {trigger}
      </button>
      {open && (
        <div
          id={id}
          role={role}
          aria-label={label}
          className={cn(
            'absolute top-full z-40 mt-2 min-w-48 animate-rise rounded-2xl border border-line bg-surface-2 p-1.5 shadow-pop',
            align === 'end' ? 'right-0' : 'left-0',
            className,
          )}
        >
          <PopoverCloseContext.Provider value={close}>{children}</PopoverCloseContext.Provider>
        </div>
      )}
    </div>
  );
}
