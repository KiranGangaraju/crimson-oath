'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FormProvider, useWatch } from 'react-hook-form';
import { DOCUMENT_FILE_TYPES, UPLOAD_LIMITS, formatBytes } from '@vellum/shared';
import { documentUploadSchema, type DocumentUploadInput } from '@vellum/shared/schemas';
import { FormError, FormFileUpload } from '@/components/forms';
import { Modal } from '@/components/feedback/Modal';
import { useToast } from '@/components/feedback/Toast';
import { Button } from '@/components/ui/Button';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { invalidateQueries } from '@/hooks/useApiQuery';
import { useZodForm } from '@/hooks/useZodForm';
import { isApiError } from '@/lib/api/errors';
import { DOCS_KEY, uploadDocument } from './api';
import { DocumentMetadataFields } from './DocumentMetadataFields';
import { EMPTY_METADATA } from './useDocumentForm';

const ACCEPT = DOCUMENT_FILE_TYPES.map((t) => `.${t.extension}`).join(',');
const UPLOAD_HINT = `PDF, images, text, CSV and Office files up to ${formatBytes(UPLOAD_LIMITS.documentMaxBytes)}`;

const titleFromFile = (name: string) =>
  name
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200);

export function DocumentUploadDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [progress, setProgress] = useState<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const submit = useCallback(
    async ({ file, ...values }: DocumentUploadInput) => {
      if (!file) return;
      abortRef.current = new AbortController();
      setProgress(0);
      try {
        const doc = await uploadDocument(file, values, setProgress, abortRef.current.signal);
        invalidateQueries(DOCS_KEY, 'dashboard', 'categories');
        toast.success(`“${doc.title}” uploaded`);
        onClose();
        router.push(`/documents/${doc.id}`);
      } catch (error) {
        if (isApiError(error) && error.code === 'ABORTED') return;
        throw error;
      } finally {
        abortRef.current = null;
        setProgress(null);
      }
    },
    [onClose, router, toast],
  );

  const { form, onSubmit } = useZodForm(documentUploadSchema, { defaultValues: { file: null, ...EMPTY_METADATA } }, submit);
  const file = useWatch({ control: form.control, name: 'file' });
  const { getValues, setValue, reset } = form;

  useEffect(() => {
    if (file && !getValues('title')) setValue('title', titleFromFile(file.name), { shouldValidate: true, shouldDirty: true });
  }, [file, getValues, setValue]);

  useEffect(() => {
    if (!open) reset({ file: null, ...EMPTY_METADATA });
  }, [open, reset]);

  const close = () => {
    abortRef.current?.abort();
    onClose();
  };
  const uploading = progress !== null;

  return (
    <Modal
      open={open}
      onClose={close}
      size="lg"
      title="Upload a document"
      description="Files are checked for type, content and size before they're stored."
      dismissible={!uploading}
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            {uploading ? 'Cancel upload' : 'Cancel'}
          </Button>
          <Button type="submit" form="upload-form" loading={form.formState.isSubmitting}>
            Upload
          </Button>
        </>
      }
    >
      <FormProvider {...form}>
        <form id="upload-form" onSubmit={onSubmit} noValidate className="space-y-5">
          <FormError />
          <FormFileUpload name="file" label="File" required accept={ACCEPT} uploadHint={UPLOAD_HINT} />
          {uploading && <ProgressBar value={progress} label="Uploading" />}
          <DocumentMetadataFields />
        </form>
      </FormProvider>
    </Modal>
  );
}
