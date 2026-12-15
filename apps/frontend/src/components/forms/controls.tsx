'use client';

import type { ReactNode } from 'react';
import { Controller, useFormContext } from 'react-hook-form';
import { Checkbox } from '@/components/ui/Checkbox';
import { DatePicker } from '@/components/ui/DatePicker';
import { FileUpload } from '@/components/ui/FileUpload';
import { Input, type InputProps } from '@/components/ui/Input';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { Radio } from '@/components/ui/Radio';
import { Select, type SelectOption } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { FormField, type FormFieldProps, useFieldIds } from './FormField';

type FieldProps = Omit<FormFieldProps, 'children'>;

function useA11y() {
  const { inputId, describedBy, invalid } = useFieldIds();
  return { id: inputId, 'aria-describedby': describedBy, invalid };
}

function InputControl({ name, ...props }: { name: string } & Omit<InputProps, 'name'>) {
  const { register } = useFormContext();
  return <Input {...useA11y()} {...register(name)} {...props} />;
}

export function FormInput({ name, label, hint, required, hideLabel, labelAside, className, ...input }: FieldProps & Omit<InputProps, 'name'>) {
  return (
    <FormField name={name} label={label} hint={hint} required={required} hideLabel={hideLabel} labelAside={labelAside} className={className}>
      <InputControl name={name} required={required} {...input} />
    </FormField>
  );
}

function TextareaControl({ name, maxLength, rows }: { name: string; maxLength?: number; rows?: number }) {
  const { control } = useFormContext();
  const a11y = useA11y();
  return (
    <Controller
      name={name}
      control={control}
      render={({ field }) => <Textarea {...a11y} {...field} value={(field.value as string | undefined) ?? ''} maxLength={maxLength} rows={rows} showCount={Boolean(maxLength)} />}
    />
  );
}

export function FormTextarea({ name, maxLength, rows = 4, ...field }: FieldProps & { maxLength?: number; rows?: number }) {
  return (
    <FormField name={name} {...field}>
      <TextareaControl name={name} maxLength={maxLength} rows={rows} />
    </FormField>
  );
}

function SelectControl({ name, options, placeholder }: { name: string; options: readonly SelectOption[]; placeholder?: string }) {
  const { register } = useFormContext();
  return <Select {...useA11y()} {...register(name)} options={options} placeholder={placeholder} />;
}

export function FormSelect({ name, options, placeholder, ...field }: FieldProps & { options: readonly SelectOption[]; placeholder?: string }) {
  return (
    <FormField name={name} {...field}>
      <SelectControl name={name} options={options} placeholder={placeholder} />
    </FormField>
  );
}

function PasswordControl({ name, showStrength, autoComplete }: { name: string; showStrength?: boolean; autoComplete: string }) {
  const { control } = useFormContext();
  const a11y = useA11y();
  return (
    <Controller
      name={name}
      control={control}
      render={({ field }) => <PasswordInput {...a11y} {...field} value={(field.value as string | undefined) ?? ''} showStrength={showStrength} autoComplete={autoComplete} />}
    />
  );
}

export function FormPassword({ name, showStrength, autoComplete = 'current-password', ...field }: FieldProps & { showStrength?: boolean; autoComplete?: string }) {
  return (
    <FormField name={name} {...field}>
      <PasswordControl name={name} showStrength={showStrength} autoComplete={autoComplete} />
    </FormField>
  );
}

function DateControl({ name, min, max }: { name: string; min?: string; max?: string }) {
  const { register } = useFormContext();
  return <DatePicker {...useA11y()} {...register(name)} min={min} max={max} />;
}

export function FormDatePicker({ name, min, max, ...field }: FieldProps & { min?: string; max?: string }) {
  return (
    <FormField name={name} {...field}>
      <DateControl name={name} min={min} max={max} />
    </FormField>
  );
}

function FileControl({ name, accept, uploadHint }: { name: string; accept?: string; uploadHint?: string }) {
  const { control } = useFormContext();
  const { inputId, describedBy, invalid } = useFieldIds();
  return (
    <Controller
      name={name}
      control={control}
      render={({ field }) => (
        <FileUpload
          id={inputId}
          describedBy={describedBy}
          invalid={invalid}
          accept={accept}
          hint={uploadHint}
          value={(field.value as File | null) ?? null}
          onChange={(file) => {
            field.onChange(file);
            field.onBlur();
          }}
        />
      )}
    />
  );
}

export function FormFileUpload({ name, accept, uploadHint, ...field }: FieldProps & { accept?: string; uploadHint?: string }) {
  return (
    <FormField name={name} {...field}>
      <FileControl name={name} accept={accept} uploadHint={uploadHint} />
    </FormField>
  );
}

/** Checkbox renders its own label, so it wires errors directly rather than through FormField. */
export function FormCheckbox({ name, label, description }: { name: string; label: ReactNode; description?: ReactNode }) {
  return (
    <FormField name={name} label={label} hideLabel>
      <CheckboxControl name={name} label={label} description={description} />
    </FormField>
  );
}

function CheckboxControl({ name, label, description }: { name: string; label: ReactNode; description?: ReactNode }) {
  const { register } = useFormContext();
  const { inputId, describedBy, invalid } = useFieldIds();
  return <Checkbox id={inputId} aria-describedby={describedBy} invalid={invalid} label={label} description={description} {...register(name)} />;
}

export function FormRadio({ name, legend, options }: { name: string; legend: string; options: { value: string; label: string; description?: string }[] }) {
  const { register, formState } = useFormContext();
  const error = formState.errors[name]?.message;
  return (
    <fieldset className="space-y-2" aria-invalid={Boolean(error) || undefined}>
      <legend className="mb-1.5 text-[13px] font-medium text-ink">{legend}</legend>
      <div className="grid gap-2 sm:grid-cols-3">
        {options.map((o) => (
          <Radio key={o.value} id={`${name}-${o.value}`} value={o.value} label={o.label} description={o.description} {...register(name)} />
        ))}
      </div>
      {typeof error === 'string' && (
        <p className="text-xs font-medium text-danger" role="alert">
          {error}
        </p>
      )}
    </fieldset>
  );
}
