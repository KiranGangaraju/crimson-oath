'use client';

import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  /** Prevent closing (e.g. during a pending request). */
  dismissible?: boolean;
  variant?: 'center' | 'drawer';
}

const WIDTHS = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl' };

/**
 * Built on the native <dialog> element: showModal() gives a real focus trap, inert background,
 * Escape handling and focus restoration without extra JavaScript.
 */
export function Modal({ open, onClose, title, description, children, footer, size = 'md', dismissible = true, variant = 'center' }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const drawer = variant === 'drawer';
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onCancel={(e) => {
        e.preventDefault();
        if (dismissible) onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && dismissible) onClose();
      }}
      className={cn(
        'border border-line bg-surface-2 p-0 text-ink shadow-pop ring-1 ring-glow backdrop:animate-fade-in open:flex open:flex-col',
        drawer
          ? 'm-0 ml-auto h-dvh max-h-dvh w-full max-w-lg animate-slide-in rounded-none rounded-l-[28px]'
          : cn('m-auto max-h-[min(90dvh,860px)] w-[calc(100%-2rem)] animate-pop rounded-[28px]', WIDTHS[size]),
      )}
    >
      {open && (
        <>
          <header className="flex items-start justify-between gap-4 border-b border-line px-6 pt-5 pb-4">
            <div>
              <h2 id={titleId} className="font-display text-xl font-bold tracking-tight">
                {title}
              </h2>
              {description && (
                <p id={descId} className="mt-1 text-sm text-ink-3">
                  {description}
                </p>
              )}
            </div>
            <button type="button" onClick={onClose} disabled={!dismissible} aria-label="Close dialog" className="-mr-2 rounded-md p-2 text-ink-3 hover:bg-sunken hover:text-ink disabled:opacity-40">
              <X className="size-4" />
            </button>
          </header>
          <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
          {footer && <footer className="flex flex-col-reverse gap-2 border-t border-line bg-surface-2 px-6 py-4 sm:flex-row sm:justify-end">{footer}</footer>}
        </>
      )}
    </dialog>
  );
}
