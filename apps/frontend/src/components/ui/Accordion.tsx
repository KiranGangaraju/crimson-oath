import { ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';

/** Disclosure list built on native <details>, so it works without JavaScript and is fully accessible. */
export function Accordion({ items }: { items: { title: ReactNode; content: ReactNode; defaultOpen?: boolean; id: string }[] }) {
  return (
    <div className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
      {items.map((item) => (
        <details key={item.id} open={item.defaultOpen} className="group">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-4 py-3.5 text-sm font-medium text-ink hover:bg-surface-2 [&::-webkit-details-marker]:hidden">
            {item.title}
            <ChevronDown aria-hidden className="size-4 text-ink-3 transition-transform group-open:rotate-180" />
          </summary>
          <div className="px-4 pb-4 text-sm text-ink-2">{item.content}</div>
        </details>
      ))}
    </div>
  );
}
