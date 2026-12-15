'use client';

import { Pencil, Plus, Tags, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { FormProvider } from 'react-hook-form';
import { CATEGORY_COLORS, FIELD_LIMITS, type Category } from '@vellum/shared';
import { categorySchema, type CategoryInput } from '@vellum/shared/schemas';
import { EmptyState } from '@/components/data-display/EmptyState';
import { ErrorState } from '@/components/data-display/ErrorState';
import { LoadingState } from '@/components/data-display/LoadingState';
import { DeleteConfirmation } from '@/components/feedback/DeleteConfirmation';
import { Modal } from '@/components/feedback/Modal';
import { useToast } from '@/components/feedback/Toast';
import { FormError, FormInput, FormRadio, FormTextarea } from '@/components/forms';
import { PageContainer } from '@/components/layout/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { CATEGORY_SWATCH } from '@/components/shared/badges';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { RequirePermission } from '@/features/auth/RequirePermission';
import { useApiMutation } from '@/hooks/useApiMutation';
import { invalidateQueries, useApiQuery } from '@/hooks/useApiQuery';
import { useZodForm } from '@/hooks/useZodForm';
import { api } from '@/lib/api/client';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/cn';
import { CATEGORIES_KEY, fetchCategories } from './api';

const EMPTY: CategoryInput = { name: '', color: 'teal', description: '' };

function CategoryDialog({ target, onClose }: { target: Category | 'new' | null; onClose: () => void }) {
  const toast = useToast();
  const editing = target && target !== 'new' ? target : null;
  const submit = useCallback(
    async (values: CategoryInput) => {
      if (editing) await api.put(`/categories/${editing.id}`, values);
      else await api.post('/categories', values);
      invalidateQueries(CATEGORIES_KEY, 'documents', 'dashboard');
      toast.success(editing ? 'Category updated' : 'Category created');
      onClose();
    },
    [editing, onClose, toast],
  );
  const { form, onSubmit } = useZodForm(categorySchema, { defaultValues: EMPTY }, submit);
  const { reset } = form;
  useEffect(() => {
    if (target) reset(editing ? { name: editing.name, color: editing.color, description: editing.description ?? '' } : EMPTY);
  }, [target, editing, reset]);

  return (
    <Modal
      open={target !== null}
      onClose={onClose}
      title={editing ? 'Edit category' : 'New category'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="category-form" loading={form.formState.isSubmitting} disabled={Boolean(editing) && !form.formState.isDirty}>
            {editing ? 'Save' : 'Create category'}
          </Button>
        </>
      }
    >
      <FormProvider {...form}>
        <form id="category-form" onSubmit={onSubmit} noValidate className="space-y-5">
          <FormError />
          <FormInput name="name" label="Name" required maxLength={FIELD_LIMITS.categoryNameMax} />
          <FormTextarea name="description" label="Description" rows={2} maxLength={FIELD_LIMITS.categoryDescriptionMax} />
          <FormRadio name="color" legend="Colour" options={CATEGORY_COLORS.map((c) => ({ value: c, label: c[0]!.toUpperCase() + c.slice(1) }))} />
        </form>
      </FormProvider>
    </Modal>
  );
}

export function CategoriesManager() {
  const list = useApiQuery(CATEGORIES_KEY, fetchCategories);
  const [dialog, setDialog] = useState<Category | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);
  const closeDialog = useCallback(() => setDialog(null), []);
  const remove = useApiMutation(useCallback((c: Category) => api.delete(`/categories/${c.id}`), []), {
    successMessage: 'Category deleted',
    invalidate: [CATEGORIES_KEY, 'documents', 'dashboard'],
    onSuccess: () => setDeleting(null),
  });

  return (
    <RequirePermission permission="categories.manage">
      <PageContainer width="narrow">
        <PageHeader kanji="分類" kanjiMeaning="Categories"
          eyebrow="Administration"
          title="Categories"
          description="Group documents so people can filter the library."
          actions={<Button icon={<Plus className="size-4" />} onClick={() => setDialog('new')}>New category</Button>}
        />
        <section className="glow-frame rounded-xl border border-line bg-surface shadow-card">
          {list.error ? (
            <ErrorState error={list.error} onRetry={list.refetch} />
          ) : !list.data ? (
            <LoadingState rows={4} />
          ) : list.data.length === 0 ? (
            <EmptyState icon={<Tags />} title="No categories yet" description="Create one to start organising documents." />
          ) : (
            <ul className="divide-y divide-line">
              {list.data.map((c) => (
                <li key={c.id} className="flex items-center gap-4 px-5 py-4">
                  <span className={cn('size-3 shrink-0 rounded-full', CATEGORY_SWATCH[c.color])} aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{c.name}</p>
                    {c.description && <p className="truncate text-[13px] text-ink-3">{c.description}</p>}
                  </div>
                  <span className="tabular text-[13px] text-ink-3">{formatNumber(c.documentCount)} docs</span>
                  <IconButton label={`Edit ${c.name}`} icon={<Pencil className="size-4" />} onClick={() => setDialog(c)} />
                  <IconButton label={`Delete ${c.name}`} icon={<Trash2 className="size-4" />} onClick={() => setDeleting(c)} />
                </li>
              ))}
            </ul>
          )}
        </section>
        <CategoryDialog target={dialog} onClose={closeDialog} />
        <DeleteConfirmation
          open={deleting !== null}
          resource="category"
          name={deleting?.name ?? ''}
          consequence={deleting?.documentCount ? `${deleting.documentCount} document(s) will become uncategorised. The documents themselves are kept.` : undefined}
          pending={remove.isPending}
          onCancel={() => setDeleting(null)}
          onConfirm={() => deleting && void remove.run(deleting).catch(() => undefined)}
        />
      </PageContainer>
    </RequirePermission>
  );
}
