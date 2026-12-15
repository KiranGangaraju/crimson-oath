'use client';

import type { DocumentDetail } from '@vellum/shared';
import { documentMetadataSchema, type DocumentMetadataInput } from '@vellum/shared/schemas';
import { useZodForm } from '@/hooks/useZodForm';
import { useUnsavedChangesWarning } from '@/hooks/useUnsavedChangesWarning';

export const EMPTY_METADATA: DocumentMetadataInput = {
  title: '',
  description: '',
  categoryId: '',
  visibility: 'PRIVATE',
  tags: [],
  sharedWithIds: [],
  reviewDate: '',
};

export function metadataFromDocument(doc: DocumentDetail): DocumentMetadataInput {
  return {
    title: doc.title,
    description: doc.description ?? '',
    categoryId: doc.category?.id ?? '',
    visibility: doc.visibility,
    tags: doc.tags,
    sharedWithIds: doc.sharedWith.map((u) => u.id),
    reviewDate: doc.reviewDate ?? '',
  };
}

/** Metadata edit form for an existing document, with an unsaved-changes guard. */
export function useDocumentForm(document: DocumentDetail, submit: (values: DocumentMetadataInput) => Promise<unknown>) {
  const result = useZodForm(documentMetadataSchema, { defaultValues: metadataFromDocument(document) }, submit);
  useUnsavedChangesWarning(result.form.formState.isDirty);
  return result;
}
