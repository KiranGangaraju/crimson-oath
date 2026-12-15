'use client';

import { FileSearch } from 'lucide-react';
import { DOCUMENT_FILE_TYPES, type DocumentDetail } from '@vellum/shared';
import { EmptyState } from '@/components/data-display/EmptyState';
import { ErrorState } from '@/components/data-display/ErrorState';
import { LoadingState } from '@/components/data-display/LoadingState';
import { buildUrl } from '@/lib/api/client';
import { useApiQuery } from '@/hooks/useApiQuery';
import { ApiError } from '@/lib/api/errors';

const TEXT_PREVIEW_LIMIT = 200 * 1024;

async function fetchText(id: string, signal: AbortSignal): Promise<{ text: string; truncated: boolean }> {
  const response = await fetch(buildUrl(`/documents/${id}/content`, { disposition: 'inline' }), { credentials: 'include', signal });
  if (!response.ok) throw await ApiError.fromResponse(response);
  // Read only as much as we will show, then cancel the stream to avoid buffering large files.
  const reader = response.body!.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  while (received < TEXT_PREVIEW_LIMIT) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.length;
  }
  const truncated = received >= TEXT_PREVIEW_LIMIT;
  if (truncated) await reader.cancel();
  const bytes = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return { text: new TextDecoder().decode(bytes.subarray(0, TEXT_PREVIEW_LIMIT)), truncated };
}

/** In-page preview for PDFs, images and text; other formats show a download prompt. */
export function DocumentPreview({ document }: { document: DocumentDetail }) {
  const kind = DOCUMENT_FILE_TYPES.find((t) => t.extension === document.extension)?.kind;
  const src = buildUrl(`/documents/${document.id}/content`, { disposition: 'inline' });
  const text = useApiQuery(kind === 'text' ? `preview:${document.id}:${document.checksum}` : null, (signal) => fetchText(document.id, signal));

  const frame = 'overflow-hidden rounded-lg border border-line bg-sunken';
  if (kind === 'image') {
    return (
      <div className={`${frame} paper-grain flex max-h-[70vh] items-center justify-center p-4`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- authenticated stream from the API; next/image cannot send credentials */}
        <img src={src} alt={`Preview of ${document.title}`} className="max-h-[66vh] max-w-full rounded-sm object-contain shadow-card" />
      </div>
    );
  }
  if (kind === 'pdf') {
    return <iframe src={src} title={`Preview of ${document.title}`} className={`${frame} h-[70vh] w-full bg-surface`} />;
  }
  if (kind === 'text') {
    if (text.error) return <ErrorState error={text.error} onRetry={text.refetch} />;
    if (!text.data) return <LoadingState label="Loading preview" />;
    return (
      <div className={frame}>
        <pre className="max-h-[70vh] overflow-auto bg-surface p-5 font-mono text-[13px] leading-6 whitespace-pre-wrap text-ink-2">{text.data.text}</pre>
        {text.data.truncated && <p className="border-t border-line px-5 py-2 text-xs text-ink-3">Preview shows the first 200 KB. Download to see the full file.</p>}
      </div>
    );
  }
  return (
    <div className={frame}>
      <EmptyState icon={<FileSearch />} title="No preview for this format" description="Download the file to open it in its native application." />
    </div>
  );
}
