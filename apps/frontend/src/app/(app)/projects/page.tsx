import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoadingState } from '@/components/data-display/LoadingState';
import { ProjectsList } from '@/features/projects/ProjectsList';

export const metadata: Metadata = { title: 'Projects' };

export default function ProjectsPage() {
  return (
    <Suspense fallback={<LoadingState rows={6} />}>
      <ProjectsList />
    </Suspense>
  );
}
