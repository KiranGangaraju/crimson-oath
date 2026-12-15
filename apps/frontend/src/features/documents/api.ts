import type { Category, DocumentDetail } from '@vellum/shared';
import type { DocumentMetadataInput } from '@vellum/shared/schemas';
import { api, uploadWithProgress } from '@/lib/api/client';

export const DOCS_KEY = 'documents';
export const CATEGORIES_KEY = 'categories';

/** Normalises form values to the API contract: shares only apply to SHARED documents. */
export function metadataPayload(values: DocumentMetadataInput) {
  return { ...values, sharedWithIds: values.visibility === 'SHARED' ? values.sharedWithIds : [] };
}

export function uploadDocument(file: File, values: DocumentMetadataInput, onProgress: (f: number) => void, signal?: AbortSignal) {
  const form = new FormData();
  const payload = metadataPayload(values);
  form.append('title', payload.title);
  form.append('visibility', payload.visibility);
  if (payload.description) form.append('description', payload.description);
  if (payload.categoryId) form.append('categoryId', payload.categoryId);
  if (payload.reviewDate) form.append('reviewDate', payload.reviewDate);
  payload.tags.forEach((t) => form.append('tags', t));
  payload.sharedWithIds.forEach((id) => form.append('sharedWithIds', id));
  form.append('file', file);
  return uploadWithProgress<DocumentDetail>('/documents', form, { onProgress, signal });
}

export function replaceDocumentFile(id: string, file: File, onProgress: (f: number) => void) {
  const form = new FormData();
  form.append('file', file);
  return uploadWithProgress<DocumentDetail>(`/documents/${id}/file`, form, { method: 'PUT', onProgress });
}

export const fetchCategories = (signal?: AbortSignal) => api.get<Category[]>('/categories', { signal });
