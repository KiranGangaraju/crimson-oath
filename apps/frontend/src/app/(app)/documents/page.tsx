import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoadingState } from '@/components/data-display/LoadingState';
import { DocumentsList } from '@/features/documents/DocumentsList';

export const metadata: Metadata = { title: 'Documents' };

export default function DocumentsPage() {
  return (
    <Suspense fallback={<LoadingState rows={6} />}>
      <DocumentsList />
    </Suspense>
  );
}
