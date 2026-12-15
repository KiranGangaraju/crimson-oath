'use client';

import { Controller, useFormContext, useWatch } from 'react-hook-form';
import { DOCUMENT_VISIBILITIES, FIELD_LIMITS, VISIBILITY_LABELS, type UserRef } from '@vellum/shared';
import { FormDatePicker, FormField, FormInput, FormRadio, FormSelect, FormTextarea } from '@/components/forms';
import { useApiQuery } from '@/hooks/useApiQuery';
import { CATEGORIES_KEY, fetchCategories } from './api';
import { PeoplePicker } from './PeoplePicker';
import { TagInput } from './TagInput';

const VISIBILITY_HINTS = {
  PRIVATE: 'Only you (and administrators).',
  SHARED: 'You and the people you choose.',
  WORKSPACE: 'Everyone in the workspace with document access.',
} as const;

const tomorrow = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
};

/** Fields shared by the upload dialog and the edit form. Must render inside a FormProvider. */
export function DocumentMetadataFields({ sharedWith = [] }: { sharedWith?: UserRef[] }) {
  const { control } = useFormContext();
  const visibility = useWatch({ control, name: 'visibility' }) as string;
  const categories = useApiQuery(CATEGORIES_KEY, fetchCategories);

  return (
    <div className="space-y-5">
      <FormInput name="title" label="Title" required maxLength={FIELD_LIMITS.documentTitleMax} />
      <FormTextarea name="description" label="Description" maxLength={FIELD_LIMITS.documentDescriptionMax} rows={3} />
      <div className="grid gap-5 sm:grid-cols-2">
        <FormSelect
          name="categoryId"
          label="Category"
          placeholder={categories.isLoading ? 'Loading…' : 'No category'}
          options={(categories.data ?? []).map((c) => ({ value: c.id, label: c.name }))}
        />
        <FormDatePicker name="reviewDate" label="Review by" hint="Optional reminder date." min={tomorrow()} />
      </div>
      <FormField name="tags" label="Tags" hint={`Up to ${FIELD_LIMITS.tagsMax}. Letters, numbers, spaces, - and _.`}>
        <Controller name="tags" control={control} render={({ field }) => <TagInput value={field.value as string[]} onChange={field.onChange} onBlur={field.onBlur} />} />
      </FormField>
      <FormRadio
        name="visibility"
        legend="Who can see it"
        options={DOCUMENT_VISIBILITIES.map((v) => ({ value: v, label: VISIBILITY_LABELS[v], description: VISIBILITY_HINTS[v] }))}
      />
      {visibility === 'SHARED' && (
        <FormField name="sharedWithIds" label="Share with" required>
          <Controller
            name="sharedWithIds"
            control={control}
            render={({ field }) => <PeoplePicker value={field.value as string[]} onChange={field.onChange} onBlur={field.onBlur} known={sharedWith} />}
          />
        </FormField>
      )}
    </div>
  );
}
