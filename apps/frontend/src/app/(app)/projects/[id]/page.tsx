import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoadingState } from '@/components/data-display/LoadingState';
import { ProjectDetailView } from '@/features/projects/ProjectDetailView';

export const metadata: Metadata = { title: 'Project' };

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense fallback={<LoadingState rows={6} />}>
      <ProjectDetailView key={id} id={id} />
    </Suspense>
  );
}
