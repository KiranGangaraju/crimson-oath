import type { Metadata } from 'next';
import { DocumentDetailView } from '@/features/documents/DocumentDetailView';

export const metadata: Metadata = { title: 'Document' };

export default async function DocumentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DocumentDetailView key={id} id={id} />;
}
