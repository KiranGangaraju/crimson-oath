'use client';

import { FileText, Upload } from 'lucide-react';
import Link from 'next/link';
import { useCallback } from 'react';
import { DOCUMENT_VISIBILITIES, VISIBILITY_LABELS, type DocumentSummary, type SortOrder } from '@vellum/shared';
import { DataTable, type Column } from '@/components/data-display/DataTable';
import { EmptyState } from '@/components/data-display/EmptyState';
import { ErrorState } from '@/components/data-display/ErrorState';
import { FilterPanel } from '@/components/data-display/FilterPanel';
import { SearchBar } from '@/components/data-display/SearchBar';
import { SortControl } from '@/components/data-display/SortControl';
import { PageContainer } from '@/components/layout/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { CategoryTag, VisibilityBadge } from '@/components/shared/badges';
import { DocumentCard } from '@/components/shared/DocumentCard';
import { FileTypeIcon } from '@/components/shared/FileTypeIcon';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Pagination } from '@/components/ui/Pagination';
import { Select } from '@/components/ui/Select';
import { useAuth } from '@/features/auth/AuthProvider';
import { useApiQuery } from '@/hooks/useApiQuery';
import { useQueryState } from '@/hooks/useQueryState';
import { api } from '@/lib/api/client';
import { formatBytes, formatDate } from '@/lib/format';
import { CATEGORIES_KEY, DOCS_KEY, fetchCategories } from './api';
import { DocumentUploadDialog } from './DocumentUploadDialog';

const DEFAULTS = { search: '', scope: 'all', categoryId: '', visibility: '', kind: '', sortBy: 'createdAt', sortOrder: 'desc', page: '1', upload: '' };
const FILTER_KEYS = ['scope', 'categoryId', 'visibility', 'kind'] as const;
const SORT_OPTIONS = [
  { value: 'createdAt', label: 'Date added' },
  { value: 'updatedAt', label: 'Last updated' },
  { value: 'title', label: 'Title' },
  { value: 'size', label: 'Size' },
];
const KIND_OPTIONS = [
  { value: 'pdf', label: 'PDF' },
  { value: 'office', label: 'Office' },
  { value: 'image', label: 'Images' },
  { value: 'text', label: 'Text & data' },
];

export function DocumentsList() {
  const { can } = useAuth();
  const [state, update] = useQueryState(DEFAULTS);
  const categories = useApiQuery(CATEGORIES_KEY, fetchCategories);
  const query = { search: state.search, scope: state.scope, categoryId: state.categoryId, visibility: state.visibility, kind: state.kind, sortBy: state.sortBy, sortOrder: state.sortOrder, page: state.page };
  const key = `${DOCS_KEY}:list:${JSON.stringify(query)}`;
  const list = useApiQuery(key, (signal) => api.list<DocumentSummary>('/documents', { query: { ...query, pageSize: 20 }, signal }));
  const activeFilters = FILTER_KEYS.filter((k) => state[k] !== DEFAULTS[k]).length;
  const closeUpload = useCallback(() => update({ upload: '' }, false), [update]);

  const columns: Column<DocumentSummary>[] = [
    {
      key: 'title',
      header: 'Document',
      sortable: true,
      cell: (d) => (
        <Link href={`/documents/${d.id}`} className="group flex items-center gap-3 rounded-sm">
          <FileTypeIcon extension={d.extension} size="sm" />
          <span className="min-w-0">
            <span className="block max-w-xs truncate font-medium group-hover:text-accent-text">{d.title}</span>
            <span className="block max-w-xs truncate text-xs text-ink-3">{d.originalName}</span>
          </span>
        </Link>
      ),
    },
    { key: 'category', header: 'Category', cell: (d) => <CategoryTag category={d.category} />, hideBelow: 'lg' },
    { key: 'visibility', header: 'Access', cell: (d) => <VisibilityBadge visibility={d.visibility} />, hideBelow: 'xl' },
    {
      key: 'owner',
      header: 'Owner',
      hideBelow: 'lg',
      cell: (d) => (
        <span className="flex items-center gap-2">
          <Avatar name={d.owner.fullName} src={d.owner.avatarUrl} size="xs" />
          <span className="truncate">{d.owner.fullName}</span>
        </span>
      ),
    },
    { key: 'size', header: 'Size', sortable: true, align: 'right', cell: (d) => <span className="tabular">{formatBytes(d.size)}</span> },
    { key: 'createdAt', header: 'Added', sortable: true, align: 'right', cell: (d) => <span className="tabular text-ink-2">{formatDate(d.createdAt)}</span>, hideBelow: 'md' },
  ];

  const filtered = Boolean(state.search) || activeFilters > 0;

  return (
    <PageContainer>
      <PageHeader kanji="書類" kanjiMeaning="Documents"
        eyebrow="Library"
        title="Documents"
        description="Everything you own, everything shared with you, and the workspace library."
        actions={
          can('documents.create') && (
            <Button icon={<Upload className="size-4" />} onClick={() => update({ upload: '1' }, false)}>
              Upload
            </Button>
          )
        }
      />
      <section className="glow-frame rounded-xl border border-line bg-surface shadow-card">
        <FilterPanel
          activeCount={activeFilters}
          onClear={() => update({ scope: '', categoryId: '', visibility: '', kind: '' })}
          search={<SearchBar value={state.search} onSearch={(search) => update({ search })} placeholder="Search titles, files, tags" label="Search documents" />}
        >
          <Select aria-label="Scope" value={state.scope} onChange={(e) => update({ scope: e.target.value })} options={[{ value: 'all', label: 'All documents' }, { value: 'mine', label: 'Owned by me' }, { value: 'shared', label: 'Shared with me' }]} />
          <Select
            aria-label="Category"
            value={state.categoryId}
            onChange={(e) => update({ categoryId: e.target.value })}
            placeholder="Any category"
            options={[{ value: 'none', label: 'Uncategorised' }, ...(categories.data ?? []).map((c) => ({ value: c.id, label: c.name }))]}
          />
          <Select aria-label="Access" value={state.visibility} onChange={(e) => update({ visibility: e.target.value })} placeholder="Any access" options={DOCUMENT_VISIBILITIES.map((v) => ({ value: v, label: VISIBILITY_LABELS[v] }))} />
          <Select aria-label="File type" value={state.kind} onChange={(e) => update({ kind: e.target.value })} placeholder="Any type" options={KIND_OPTIONS} />
          <SortControl options={SORT_OPTIONS} sortBy={state.sortBy} sortOrder={state.sortOrder as SortOrder} onChange={(sortBy, sortOrder) => update({ sortBy, sortOrder })} />
        </FilterPanel>
        {list.error ? (
          <ErrorState error={list.error} onRetry={list.refetch} />
        ) : (
          <DataTable
            caption="Documents"
            columns={columns}
            rows={list.data?.data}
            rowKey={(d) => d.id}
            loading={list.isLoading}
            refreshing={list.isFetching}
            sort={{ by: state.sortBy, order: state.sortOrder as SortOrder }}
            onSort={(sortBy, sortOrder) => update({ sortBy, sortOrder })}
            mobileCard={(d) => <DocumentCard document={d} />}
            empty={
              filtered ? (
                <EmptyState icon={<FileText />} title="No documents match" description="Try a different search or clear the filters." action={<Button variant="secondary" onClick={() => update({ search: '', scope: '', categoryId: '', visibility: '', kind: '' })}>Clear search and filters</Button>} />
              ) : (
                <EmptyState
                  icon={<FileText />}
                  title="Your library is empty"
                  description="Upload a document to get started. You decide who can see it."
                  action={can('documents.create') && <Button icon={<Upload className="size-4" />} onClick={() => update({ upload: '1' }, false)}>Upload a document</Button>}
                />
              )
            }
          />
        )}
        {list.data && list.data.meta.total > 0 && <Pagination meta={list.data.meta} onPageChange={(page) => update({ page: String(page) }, false)} label="documents" />}
      </section>
      {can('documents.create') && <DocumentUploadDialog open={state.upload === '1'} onClose={closeUpload} />}
    </PageContainer>
  );
}
