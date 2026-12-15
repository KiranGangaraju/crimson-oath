import { useId, type ReactElement, cloneElement, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * CSS-only tooltip shown on hover and keyboard focus. The trigger is described by the tooltip
 * text via aria-describedby, so assistive technology announces it too.
 */
export function Tooltip({ content, children, side = 'top' }: { content: ReactNode; children: ReactElement<{ 'aria-describedby'?: string }>; side?: 'top' | 'bottom' }) {
  const id = useId();
  return (
    <span className="group/tip relative inline-flex">
      {cloneElement(children, { 'aria-describedby': id })}
      <span
        role="tooltip"
        id={id}
        className={cn(
          'pointer-events-none absolute left-1/2 z-50 w-max max-w-60 -translate-x-1/2 rounded-sm bg-ink px-2 py-1 text-xs text-canvas opacity-0 shadow-pop transition-opacity delay-150 duration-150',
          'group-hover/tip:opacity-100 group-has-[:focus-visible]/tip:opacity-100',
          side === 'top' ? 'bottom-full mb-2' : 'top-full mt-2',
        )}
      >
        {content}
      </span>
    </span>
  );
}
