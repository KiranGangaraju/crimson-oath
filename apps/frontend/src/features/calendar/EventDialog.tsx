'use client';

import { Check } from 'lucide-react';
import { useCallback } from 'react';
import {
  Controller,
  FormProvider,
  useFormContext,
  useWatch,
  type UseFormReturn,
} from 'react-hook-form';
import {
  ACCENT_COLOR_LABELS,
  ACCENT_COLORS,
  CALENDAR_LIMITS,
  EVENT_VISIBILITIES,
  EVENT_VISIBILITY_HINTS,
  EVENT_VISIBILITY_LABELS,
  eventFormSchema,
  eventWindowFromForm,
  type CalendarEventItem,
  type EventFormInput,
  type EventPayload,
} from '@vellum/shared';
import {
  FormError,
  FormField,
  FormInput,
  FormRadio,
  FormSelect,
  FormTextarea,
} from '@/components/forms';
import { useFieldIds } from '@/components/forms/FormField';
import { Modal } from '@/components/feedback/Modal';
import { useToast } from '@/components/feedback/Toast';
import { Button } from '@/components/ui/Button';
import { DatePicker } from '@/components/ui/DatePicker';
import { fieldClasses } from '@/components/ui/field-styles';
import { Switch } from '@/components/ui/Switch';
import { useAuth } from '@/features/auth/AuthProvider';
import { invalidateQueries, useApiQuery } from '@/hooks/useApiQuery';
import { useZodForm } from '@/hooks/useZodForm';
import { cn } from '@/lib/cn';
import {
  createEvent,
  EVENT_PROJECTS_KEY,
  EVENTS_KEY,
  fetchEventProjects,
  replaceEvent,
} from './api';
import { AttendeePicker } from './AttendeePicker';
import { DAY_MS, dayToKey, eventDays, localKey, localTime } from './dates';
import { TONES } from './tones';

export type EventDialogState =
  | { kind: 'create'; day: number; hour?: number; allDay?: boolean }
  | { kind: 'edit'; event: CalendarEventItem };

const pad = (n: number) => String(n).padStart(2, '0');

function defaultsFor(state: EventDialogState): EventFormInput {
  if (state.kind === 'edit') {
    const e = state.event;
    const { first, last } = eventDays(e);
    return {
      title: e.title,
      description: e.description ?? '',
      location: e.location ?? '',
      allDay: e.allDay,
      startDate: e.allDay ? dayToKey(first) : localKey(new Date(e.startsAt)),
      startTime: e.allDay ? '09:00' : localTime(e.startsAt),
      endDate: e.allDay ? dayToKey(last) : localKey(new Date(e.endsAt)),
      endTime: e.allDay ? '10:00' : localTime(e.endsAt),
      color: e.color,
      visibility: e.visibility,
      attendeeIds: e.attendees.map((a) => a.user.id),
      projectId: e.project?.id ?? '',
    };
  }
  const hour = Math.min(state.hour ?? 9, 22);
  return {
    title: '',
    description: '',
    location: '',
    allDay: state.allDay ?? false,
    startDate: dayToKey(state.day),
    startTime: `${pad(hour)}:00`,
    endDate: dayToKey(state.day),
    endTime: `${pad(hour + 1)}:00`,
    color: 'sakura',
    visibility: 'ATTENDEES',
    attendeeIds: [],
    projectId: '',
  };
}

function toPayload(values: EventFormInput): EventPayload {
  return {
    title: values.title,
    description: values.description,
    location: values.location,
    ...eventWindowFromForm(values),
    allDay: values.allDay,
    color: values.color,
    visibility: values.visibility,
    attendeeIds: values.attendeeIds,
    projectId: values.projectId || null,
  };
}

/** Moving the start keeps the event's length, the way every calendar app behaves. */
function useKeepDuration(form: UseFormReturn<EventFormInput>) {
  return useCallback(
    (field: 'startDate' | 'startTime', next: string) => {
      const values = form.getValues();
      const before = { ...values };
      const after = { ...values, [field]: next };
      form.setValue(field, next, { shouldDirty: true, shouldValidate: true });
      if (!/^\d{4}-\d{2}-\d{2}$/.test(after.startDate) || !/^\d{2}:\d{2}$/.test(after.startTime))
        return;
      const old = eventWindowFromForm(before);
      const duration = Date.parse(old.endsAt) - Date.parse(old.startsAt);
      if (!Number.isFinite(duration) || duration <= 0) return;
      if (values.allDay) {
        const start = Date.parse(`${after.startDate}T00:00:00Z`);
        form.setValue('endDate', new Date(start + duration - DAY_MS).toISOString().slice(0, 10), {
          shouldDirty: true,
          shouldValidate: true,
        });
        return;
      }
      const end = new Date(Date.parse(`${after.startDate}T${after.startTime}:00`) + duration);
      form.setValue('endDate', localKey(end), { shouldDirty: true, shouldValidate: true });
      form.setValue('endTime', `${pad(end.getHours())}:${pad(end.getMinutes())}`, {
        shouldDirty: true,
        shouldValidate: true,
      });
    },
    [form],
  );
}

function ColorSwatches() {
  const { register } = useFormContext<EventFormInput>();
  const selected = useWatch<EventFormInput, 'color'>({ name: 'color' });
  return (
    <fieldset>
      <legend className="mb-1.5 text-[13px] font-medium text-ink">Colour</legend>
      <div className="flex flex-wrap gap-2">
        {ACCENT_COLORS.map((color) => (
          <label key={color} className="relative cursor-pointer" title={ACCENT_COLOR_LABELS[color]}>
            <input type="radio" value={color} {...register('color')} className="peer sr-only" />
            <span className="sr-only">{ACCENT_COLOR_LABELS[color]}</span>
            <span
              aria-hidden
              className={cn(
                'flex size-8 items-center justify-center rounded-sm text-white ring-offset-2 ring-offset-surface-solid transition-transform duration-200 peer-focus-visible:ring-2 hover:scale-110',
                TONES[color].dot,
                TONES[color].ring,
                selected === color && 'scale-110 ring-2',
              )}
            >
              {selected === color && <Check className="size-4 animate-pop" />}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function EventForm({ state, onClose }: { state: EventDialogState; onClose: () => void }) {
  const toast = useToast();
  const { user } = useAuth();
  const projects = useApiQuery(EVENT_PROJECTS_KEY, fetchEventProjects);
  const editing = state.kind === 'edit' ? state.event : null;
  const organizerId = editing?.organizer.id ?? user.id;

  const submit = useCallback(
    async (values: EventFormInput) => {
      const payload = toPayload(values);
      const saved = editing ? await replaceEvent(editing.id, payload) : await createEvent(payload);
      invalidateQueries(EVENTS_KEY, 'dashboard');
      toast.success(editing ? `“${saved.title}” updated` : `“${saved.title}” scheduled`);
      onClose();
    },
    [editing, onClose, toast],
  );

  const { form, onSubmit } = useZodForm(
    eventFormSchema,
    { defaultValues: defaultsFor(state) },
    submit,
  );
  const allDay = useWatch({ control: form.control, name: 'allDay' });
  const keepDuration = useKeepDuration(form);
  const projectOptions = [...(projects.data ?? [])];
  if (editing?.project && !projectOptions.some((p) => p.id === editing.project?.id))
    projectOptions.push(editing.project);

  return (
    <FormProvider {...form}>
      <form id="event-form" onSubmit={onSubmit} noValidate className="space-y-5">
        <FormError />
        <FormInput
          name="title"
          label="Title"
          required
          maxLength={CALENDAR_LIMITS.titleMax}
          placeholder="e.g. Sprint planning"
          autoFocus
        />

        <div className="rounded-lg border border-line bg-surface-2 p-4">
          <Controller
            name="allDay"
            control={form.control}
            render={({ field }) => (
              <Switch
                id="event-all-day"
                checked={field.value}
                onChange={field.onChange}
                label="All day"
                description="Blocks out whole days in every time zone."
              />
            )}
          />
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <FormField name="startDate" label="Starts" required>
              <DateInput name="startDate" onValue={(v) => keepDuration('startDate', v)} />
            </FormField>
            {!allDay && (
              <FormField name="startTime" label="Start time" required>
                <TimeInput name="startTime" onValue={(v) => keepDuration('startTime', v)} />
              </FormField>
            )}
            <FormField name="endDate" label={allDay ? 'Last day' : 'Ends'} required>
              <DateInput name="endDate" />
            </FormField>
            {!allDay && (
              <FormField name="endTime" label="End time" required>
                <TimeInput name="endTime" />
              </FormField>
            )}
          </div>
        </div>

        <FormInput
          name="location"
          label="Location"
          maxLength={CALENDAR_LIMITS.locationMax}
          placeholder="Room, address or video link"
        />
        <FormTextarea
          name="description"
          label="Description"
          maxLength={CALENDAR_LIMITS.descriptionMax}
          rows={3}
        />
        <ColorSwatches />
        <FormRadio
          name="visibility"
          legend="Who can see it"
          options={EVENT_VISIBILITIES.map((v) => ({
            value: v,
            label: EVENT_VISIBILITY_LABELS[v],
            description: EVENT_VISIBILITY_HINTS[v],
          }))}
        />
        <FormField
          name="attendeeIds"
          label="Attendees"
          hint="They'll get an invitation and can reply."
        >
          <Controller
            name="attendeeIds"
            control={form.control}
            render={({ field }) => (
              <AttendeePicker
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                known={editing?.attendees.map((a) => a.user) ?? []}
                excludeId={organizerId}
              />
            )}
          />
        </FormField>
        <FormSelect
          name="projectId"
          label="Project"
          hint="Optional. Only projects you belong to."
          placeholder={projects.isLoading ? 'Loading…' : 'No project'}
          options={projectOptions.map((p) => ({ value: p.id, label: `${p.key} · ${p.name}` }))}
        />

        <div className="sticky -bottom-5 -mx-6 -mb-5 flex flex-col-reverse gap-2 border-t border-line bg-surface-2 px-6 py-4 backdrop-blur-xl sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={onClose} disabled={form.formState.isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" loading={form.formState.isSubmitting}>
            {editing ? 'Save changes' : 'Schedule event'}
          </Button>
        </div>
      </form>
    </FormProvider>
  );
}

function DateInput({
  name,
  onValue,
}: {
  name: 'startDate' | 'endDate';
  onValue?: (value: string) => void;
}) {
  const { register } = useFormContext<EventFormInput>();
  const ids = useFieldIdsSafe();
  const field = register(name);
  return (
    <DatePicker
      {...field}
      {...ids}
      invalid={Boolean(ids['aria-invalid'])}
      onChange={(e) => {
        if (onValue) onValue(e.target.value);
        else void field.onChange(e);
      }}
    />
  );
}

function TimeInput({
  name,
  onValue,
}: {
  name: 'startTime' | 'endTime';
  onValue?: (value: string) => void;
}) {
  const { register } = useFormContext<EventFormInput>();
  const ids = useFieldIdsSafe();
  const field = register(name);
  return (
    <input
      type="time"
      step={300}
      {...field}
      {...ids}
      onChange={(e) => {
        if (onValue) onValue(e.target.value);
        else void field.onChange(e);
      }}
      className={fieldInput(ids['aria-invalid'])}
    />
  );
}

export function EventDialog({
  state,
  onClose,
}: {
  state: EventDialogState | null;
  onClose: () => void;
}) {
  return (
    <Modal
      open={state !== null}
      onClose={onClose}
      size="lg"
      title={state?.kind === 'edit' ? 'Edit event' : 'New event'}
      description={
        state?.kind === 'edit'
          ? 'Changing the time asks everyone to reply again.'
          : 'Invitees are notified as soon as you save.'
      }
    >
      {state && (
        <EventForm
          key={state.kind === 'edit' ? state.event.id : `new-${state.day}-${state.hour ?? ''}`}
          state={state}
          onClose={onClose}
        />
      )}
    </Modal>
  );
}

function useFieldIdsSafe() {
  const { inputId, describedBy, invalid } = useFieldIds();
  return { id: inputId, 'aria-describedby': describedBy, 'aria-invalid': invalid || undefined };
}

const fieldInput = (invalid: boolean | undefined) => fieldClasses(invalid, 'tabular h-10');
