import type { ActivityEntry } from '@vellum/shared';
import { ActivityItem } from '@/components/shared/ActivityItem';

/** Vertical timeline of activity entries joined by a hairline rail. */
export function ActivityTimeline({ entries, compact }: { entries: ActivityEntry[]; compact?: boolean }) {
  return (
    <ol className="relative">
      {entries.map((entry, i) => (
        <li key={entry.id} className="relative pl-12">
          {i < entries.length - 1 && <span aria-hidden className="absolute top-9 bottom-0 left-[17px] w-px bg-line" />}
          <ActivityItem entry={entry} compact={compact} />
        </li>
      ))}
    </ol>
  );
}
