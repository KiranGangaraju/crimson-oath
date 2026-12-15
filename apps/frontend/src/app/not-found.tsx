import { FileQuestion } from 'lucide-react';
import Link from 'next/link';
import { EmptyState } from '@/components/data-display/EmptyState';
import { buttonClasses } from '@/components/ui/Button';

export default function NotFound() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-6">
      <EmptyState
        icon={<FileQuestion />}
        title="This page doesn't exist"
        description="The link may be outdated, or the item was removed."
        action={<Link href="/dashboard" className={buttonClasses('primary')}>Go to overview</Link>}
      />
    </main>
  );
}
