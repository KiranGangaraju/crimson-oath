'use client';

import { Controller, useFormContext } from 'react-hook-form';
import { PERMISSION_DEFINITIONS } from '@vellum/shared';
import { Checkbox } from '@/components/ui/Checkbox';

const GROUPS = ['Workspace', 'People', 'Documents', 'Governance'] as const;

/** Permission checklist grouped by area. Permissions the editor lacks are disabled (they cannot grant them). */
export function PermissionPicker({ name, grantable, disabled }: { name: string; grantable: ReadonlySet<string>; disabled?: boolean }) {
  const { control, formState } = useFormContext();
  const error = (formState.errors[name]?.message as string | undefined) ?? undefined;
  return (
    <Controller
      name={name}
      control={control}
      render={({ field }) => {
        const value = new Set(field.value as string[]);
        const toggle = (key: string, on: boolean) => {
          const next = new Set(value);
          if (on) next.add(key);
          else next.delete(key);
          field.onChange([...next]);
        };
        return (
          <fieldset aria-invalid={Boolean(error) || undefined} className="space-y-5">
            <legend className="mb-2 text-[13px] font-medium">Permissions</legend>
            {GROUPS.map((group) => (
              <div key={group}>
                <p className="mb-2 text-[11px] font-medium tracking-[0.14em] text-ink-3 uppercase">{group}</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {PERMISSION_DEFINITIONS.filter((p) => p.group === group).map((p) => (
                    <Checkbox
                      key={p.key}
                      label={p.label}
                      description={grantable.has(p.key) ? p.description : `${p.description} (You don't hold this permission.)`}
                      checked={value.has(p.key)}
                      disabled={disabled || (!grantable.has(p.key) && !value.has(p.key))}
                      onChange={(e) => toggle(p.key, e.target.checked)}
                      onBlur={field.onBlur}
                    />
                  ))}
                </div>
              </div>
            ))}
            {error && (
              <p className="text-xs font-medium text-danger" role="alert">
                {error}
              </p>
            )}
          </fieldset>
        );
      }}
    />
  );
}
