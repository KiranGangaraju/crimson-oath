'use client';

import { Download, FileUp, Pencil, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useRef, useState } from 'react';
import { FormProvider } from 'react-hook-form';
import { DOCUMENT_FILE_TYPES, type ActivityEntry, type DocumentDetail } from '@vellum/shared';
import { validateDocumentFile, type DocumentMetadataInput } from '@vellum/shared/schemas';
import { ActivityTimeline } from '@/components/data-display/ActivityTimeline';
import { ErrorState } from '@/components/data-display/ErrorState';
import { LoadingState } from '@/components/data-display/LoadingState';
import { DeleteConfirmation } from '@/components/feedback/DeleteConfirmation';
import { useToast } from '@/components/feedback/Toast';
import { FormActions, FormError, FormResetButton, FormSubmitButton } from '@/components/forms';
import { PageContainer } from '@/components/layout/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { CategoryTag, VisibilityBadge } from '@/components/shared/badges';
import { DocumentPreview } from '@/components/shared/DocumentPreview';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Tabs } from '@/components/ui/Tabs';
import { useApiMutation } from '@/hooks/useApiMutation';
import { invalidateQueries, setQueryData, useApiQuery } from '@/hooks/useApiQuery';
import { api, buildUrl, ensureFreshSession } from '@/lib/api/client';
import { errorMessage } from '@/lib/api/errors';
import { formatBytes, formatDate, formatDateTime, formatNumber } from '@/lib/format';
import { DOCS_KEY, metadataPayload, replaceDocumentFile } from './api';
import { DocumentMetadataFields } from './DocumentMetadataFields';
import { useDocumentForm } from './useDocumentForm';

const ACCEPT = DOCUMENT_FILE_TYPES.map((t) => `.${t.extension}`).join(',');

function EditForm({ document, onSaved }: { document: DocumentDetail; onSaved: (doc: DocumentDetail) => void }) {
  const toast = useToast();
  const submit = useCallback(
    async (values: DocumentMetadataInput) => {
      const updated = await api.patch<DocumentDetail>(`/documents/${document.id}`, metadataPayload(values));
      onSaved(updated);
      toast.success('Changes saved');
    },
    [document.id, onSaved, toast],
  );
  const { form, onSubmit } = useDocumentForm(document, submit);
  return (
    <FormProvider {...form}>
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        <FormError />
        <DocumentMetadataFields sharedWith={document.sharedWith} />
        <FormActions>
          <FormResetButton />
          <FormSubmitButton requireDirty>Save changes</FormSubmitButton>
        </FormActions>
      </form>
    </FormProvider>
  );
}

function Details({ document }: { document: DocumentDetail }) {
  const rows: [string, React.ReactNode][] = [
    ['Owner', (
      <span key="o" className="flex items-center gap-2">
        <Avatar name={document.owner.fullName} src={document.owner.avatarUrl} size="xs" />
        {document.owner.fullName}
      </span>
    )],
    ['Category', <CategoryTag key="c" category={document.category} />],
    ['Access', <VisibilityBadge key="v" visibility={document.visibility} />],
    ['File', <span key="f" className="break-all">{document.originalName}</span>],
    ['Size', <span key="s" className="tabular">{formatBytes(document.size)}</span>],
    ['Review by', document.reviewDate ? formatDate(document.reviewDate) : '—'],
    ['Downloads', <span key="d" className="tabular">{formatNumber(document.downloadCount)}</span>],
    ['Added', formatDateTime(document.createdAt)],
    ['Updated', formatDateTime(document.updatedAt)],
    ['SHA-256', <code key="h" className="font-mono text-[11px] break-all text-ink-3">{document.checksum}</code>],
  ];
  return (
    <div className="space-y-5">
      {document.description && <p className="text-[15px] leading-7 whitespace-pre-line text-ink-2">{document.description}</p>}
      <dl className="divide-y divide-line text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="grid grid-cols-[7rem_1fr] gap-3 py-2.5">
            <dt className="text-ink-3">{label}</dt>
            <dd className="min-w-0">{value}</dd>
          </div>
        ))}
      </dl>
      {document.tags.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Tags">
          {document.tags.map((t) => <li key={t}><Badge>{t}</Badge></li>)}
        </ul>
      )}
      {document.visibility === 'SHARED' && (
        <div>
          <h3 className="mb-2 text-[13px] font-medium text-ink-3">Shared with</h3>
          <ul className="space-y-2">
            {document.sharedWith.map((u) => (
              <li key={u.id} className="flex items-center gap-2.5 text-sm">
                <Avatar name={u.fullName} src={u.avatarUrl} size="sm" />
                <span className="min-w-0">
                  <span className="block truncate">{u.fullName}</span>
                  <span className="block truncate text-xs text-ink-3">{u.email}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function History({ id }: { id: string }) {
  const history = useApiQuery(`${DOCS_KEY}:history:${id}`, (signal) => api.list<ActivityEntry>(`/documents/${id}/activity`, { query: { pageSize: 50 }, signal }));
  if (history.error) return <ErrorState error={history.error} onRetry={history.refetch} />;
  if (!history.data) return <LoadingState rows={4} />;
  if (!history.data.data.length) return <p className="py-6 text-center text-sm text-ink-3">No activity recorded yet.</p>;
  return <ActivityTimeline entries={history.data.data} />;
}

export function DocumentDetailView({ id }: { id: string }) {
  const router = useRouter();
  const toast = useToast();
  const key = `${DOCS_KEY}:detail:${id}`;
  const doc = useApiQuery(key, (signal) => api.get<DocumentDetail>(`/documents/${id}`, { signal }));
  const [tab, setTab] = useState<'details' | 'edit' | 'history'>('details');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [replaceProgress, setReplaceProgress] = useState<number | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const onSaved = useCallback(
    (updated: DocumentDetail) => {
      setQueryData(key, updated);
      invalidateQueries(`${DOCS_KEY}:list`, `${DOCS_KEY}:history`, 'dashboard');
      setTab('details');
    },
    [key],
  );

  const remove = useApiMutation(useCallback(() => api.delete(`/documents/${id}`), [id]), {
    successMessage: 'Document deleted',
    invalidate: [`${DOCS_KEY}:list`, 'dashboard', 'categories'],
    onSuccess: () => router.replace('/documents'),
  });

  const download = async () => {
    await ensureFreshSession();
    window.location.assign(buildUrl(`/documents/${id}/content`, { disposition: 'attachment' }));
  };

  const replace = async (file: File | undefined) => {
    if (fileInput.current) fileInput.current.value = '';
    if (!file || replaceProgress !== null) return;
    const problem = validateDocumentFile(file);
    if (problem) return toast.error(problem);
    setReplaceProgress(0);
    try {
      onSaved(await replaceDocumentFile(id, file, setReplaceProgress));
      toast.success('File replaced');
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setReplaceProgress(null);
    }
  };

  if (doc.error) {
    return (
      <PageContainer>
        <ErrorState error={doc.error} onRetry={doc.refetch} />
      </PageContainer>
    );
  }
  if (!doc.data) return <LoadingState rows={6} label="Loading document" />;
  const d = doc.data;

  return (
    <PageContainer>
      <PageHeader kanji="書類" kanjiMeaning="Document"
        back={{ href: '/documents', label: 'All documents' }}
        title={d.title}
        description={`${d.originalName} · ${formatBytes(d.size)}`}
        actions={
          <>
            <Button variant="secondary" icon={<Download className="size-4" />} onClick={() => void download()}>
              Download
            </Button>
            {d.canEdit && (
              <>
                <Button variant="secondary" icon={<FileUp className="size-4" />} onClick={() => fileInput.current?.click()} disabled={replaceProgress !== null}>
                  Replace file
                </Button>
                <input ref={fileInput} type="file" accept={ACCEPT} hidden onChange={(e) => void replace(e.target.files?.[0])} aria-label="Choose a replacement file" />
                <Button variant="ghost" icon={<Trash2 className="size-4" />} onClick={() => setConfirmDelete(true)} className="text-danger hover:text-danger">
                  Delete
                </Button>
              </>
            )}
          </>
        }
      />
      {replaceProgress !== null && <ProgressBar value={replaceProgress} label="Uploading replacement" className="mb-6" />}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
        <DocumentPreview document={d} />
        <aside className="glow-frame rounded-xl border border-line bg-surface p-5 shadow-card">
          <Tabs
            label="Document information"
            value={tab}
            onChange={setTab}
            items={[
              { key: 'details', label: 'Details', content: <Details document={d} /> },
              ...(d.canEdit ? [{ key: 'edit' as const, label: 'Edit', icon: <Pencil className="size-3.5" />, content: <EditForm key={d.updatedAt} document={d} onSaved={onSaved} /> }] : []),
              { key: 'history', label: 'History', content: <History id={id} /> },
            ]}
          />
        </aside>
      </div>
      <DeleteConfirmation
        open={confirmDelete}
        resource="document"
        name={d.title}
        consequence="The file and its sharing settings will be permanently removed."
        pending={remove.isPending}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => void remove.run().catch(() => setConfirmDelete(false))}
      />
    </PageContainer>
  );
}
