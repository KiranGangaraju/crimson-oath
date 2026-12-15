import Link from 'next/link';
import type { DocumentSummary } from '@vellum/shared';
import { Avatar } from '@/components/ui/Avatar';
import { formatBytes, formatRelative } from '@/lib/format';
import { CategoryTag, VisibilityBadge } from './badges';
import { FileTypeIcon } from './FileTypeIcon';

/** Compact document summary used on mobile lists and the dashboard. */
export function DocumentCard({ document }: { document: DocumentSummary }) {
  return (
    <Link href={`/documents/${document.id}`} className="group flex items-start gap-3 rounded-lg p-4 transition-colors hover:bg-surface-2 focus-visible:bg-surface-2">
      <FileTypeIcon extension={document.extension} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium text-ink group-hover:text-accent-text">{document.title}</p>
        <p className="mt-0.5 truncate text-[13px] text-ink-3">
          {document.originalName} · <span className="tabular">{formatBytes(document.size)}</span>
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <CategoryTag category={document.category} />
          <VisibilityBadge visibility={document.visibility} />
        </div>
      </div>
      <div className="hidden shrink-0 flex-col items-end gap-1.5 sm:flex">
        <Avatar name={document.owner.fullName} src={document.owner.avatarUrl} size="xs" />
        <span className="text-xs text-ink-3">{formatRelative(document.updatedAt)}</span>
      </div>
    </Link>
  );
}
