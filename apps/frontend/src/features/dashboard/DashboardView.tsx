'use client';

import { CountUp } from '@/components/ui/CountUp';
import { Activity, CalendarClock, FileText, HardDrive, Upload, Users } from 'lucide-react';
import Link from 'next/link';
import type { DashboardSummary } from '@vellum/shared';
import { ActivityTimeline } from '@/components/data-display/ActivityTimeline';
import { EmptyState } from '@/components/data-display/EmptyState';
import { ErrorState } from '@/components/data-display/ErrorState';
import { StatCard } from '@/components/data-display/StatCard';
import { PageContainer } from '@/components/layout/PageContainer';
import { DocumentCard } from '@/components/shared/DocumentCard';
import { buttonClasses } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { useAuth } from '@/features/auth/AuthProvider';
import { useApiQuery } from '@/hooks/useApiQuery';
import { api } from '@/lib/api/client';
import { formatBytes, formatNumber } from '@/lib/format';
import { MyTasksPanel, UpcomingEventsPanel } from './DashboardAgenda';
import { CategoryChart, FileTypeChart, UploadsChart } from './charts';
import { HeroBanner } from './HeroBanner';

function greeting(): string {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export function DashboardView() {
  const { user, can } = useAuth();
  const { data, error, isLoading, refetch } = useApiQuery('dashboard', (signal) => api.get<DashboardSummary>('/dashboard/summary', { signal }));

  return (
    <PageContainer>
      <HeroBanner
        title={
          <>
            {greeting()}, <span className="text-gradient">{user.firstName}</span>
          </>
        }
        subtitle="Here is what's happening across your workspace today."
        actions={
          can('documents.create') && (
            <Link href="/documents?upload=1" className={buttonClasses('primary')}>
              <Upload className="size-4" aria-hidden /> Upload document
            </Link>
          )
        }
      />
      {error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : (
        <div className="space-y-6">
          <div className="stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard loading={isLoading} label="Documents" icon={<FileText />} value={formatNumber(data?.documents.accessible ?? 0)} hint={`${formatNumber(data?.documents.owned ?? 0)} owned by you`} />
            <StatCard loading={isLoading} label="New this month" icon={<Upload />} value={formatNumber(data?.documents.uploadedLast30Days ?? 0)} hint="Uploaded in the last 30 days" />
            <StatCard loading={isLoading} label="Storage used" icon={<HardDrive />} value={formatBytes(data?.documents.storageBytes ?? 0)} hint="Your uploads" />
            {data?.people ? (
              <StatCard label="People" icon={<Users />} value={formatNumber(data.people.active)} hint={`${data.people.pending} pending · ${data.people.deactivated} deactivated`} />
            ) : (
              <StatCard loading={isLoading} label="Due for review" icon={<CalendarClock />} value={formatNumber(data?.documents.dueForReview ?? 0)} hint="Within the next 30 days" />
            )}
          </div>

          {(can('projects.read') || can('calendar.read')) && (
            <div className="grid gap-4 lg:grid-cols-2">
              {can('projects.read') && <MyTasksPanel />}
              {can('calendar.read') && <UpcomingEventsPanel />}
            </div>
          )}

          {isLoading || !data ? (
            <div className="grid gap-4 lg:grid-cols-3">
              <Skeleton className="h-80 lg:col-span-2" />
              <Skeleton className="h-80" />
            </div>
          ) : (
            <>
              <div className="grid gap-4 lg:grid-cols-3">
                <div className="lg:col-span-2">
                  <UploadsChart data={data.uploadsByDay} />
                </div>
                <FileTypeChart data={data.documentsByType} />
              </div>
              <div className="grid gap-4 lg:grid-cols-3">
                <CategoryChart data={data.documentsByCategory} />
                <section className="glow-frame rounded-xl border border-line bg-surface shadow-card lg:col-span-2" aria-labelledby="recent-docs">
                  <header className="flex items-center justify-between px-5 pt-5 pb-2">
                    <h2 id="recent-docs" className="font-display text-lg font-bold">Recently updated</h2>
                    <Link href="/documents" className="rounded-sm text-[13px] text-accent-text hover:underline">View all</Link>
                  </header>
                  {data.recentDocuments.length ? (
                    <div className="divide-y divide-line px-1 pb-1">
                      {data.recentDocuments.map((d) => <DocumentCard key={d.id} document={d} />)}
                    </div>
                  ) : (
                    <EmptyState icon={<FileText />} title="No documents yet" description="Uploads you can access will appear here." />
                  )}
                </section>
              </div>
              <section className="glow-frame rounded-xl border border-line bg-surface p-5 shadow-card" aria-labelledby="recent-activity">
                <header className="mb-4 flex items-center justify-between">
                  <h2 id="recent-activity" className="font-display text-lg font-bold">
                    Recent activity <span className="ml-1 text-[13px] font-normal text-ink-3 "><CountUp value={formatNumber(data.activityLast7Days)} /> events this week</span>
                  </h2>
                  <Link href="/activity" className="rounded-sm text-[13px] text-accent-text hover:underline">Full history</Link>
                </header>
                {data.recentActivity.length ? (
                  <ActivityTimeline entries={data.recentActivity} compact />
                ) : (
                  <EmptyState icon={<Activity />} title="Nothing yet" description="Sign-ins, uploads and changes will show up here." />
                )}
              </section>
            </>
          )}
        </div>
      )}
    </PageContainer>
  );
}
