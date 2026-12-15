'use client';

import { Eye, EyeOff } from 'lucide-react';
import { forwardRef, useState } from 'react';
import { passwordStrength } from '@vellum/shared';
import { cn } from '@/lib/cn';
import { Input, type InputProps } from './Input';

const STRENGTH = [
  { label: 'Too weak', tone: 'bg-danger' },
  { label: 'Weak', tone: 'bg-danger' },
  { label: 'Fair', tone: 'bg-warning' },
  { label: 'Strong', tone: 'bg-success' },
  { label: 'Excellent', tone: 'bg-success' },
] as const;

export interface PasswordInputProps extends Omit<InputProps, 'type' | 'trailing'> {
  showStrength?: boolean;
}

export const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(function PasswordInput(
  { showStrength, value, ...props },
  ref,
) {
  const [visible, setVisible] = useState(false);
  const score = passwordStrength(typeof value === 'string' ? value : '');
  const meta = STRENGTH[score];
  return (
    <div>
      <Input
        ref={ref}
        type={visible ? 'text' : 'password'}
        value={value}
        autoCapitalize="off"
        spellCheck={false}
        trailing={
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? 'Hide password' : 'Show password'}
            aria-pressed={visible}
            className="flex size-8 items-center justify-center rounded-sm text-ink-3 hover:bg-sunken hover:text-ink"
          >
            {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        }
        {...props}
      />
      {showStrength && typeof value === 'string' && value.length > 0 && (
        <div className="mt-2 flex items-center gap-3" aria-live="polite">
          <div className="flex flex-1 gap-1" aria-hidden>
            {[1, 2, 3, 4].map((step) => (
              <span key={step} className={cn('h-1 flex-1 rounded-full transition-colors', score >= step ? meta.tone : 'bg-line')} />
            ))}
          </div>
          <span className="text-xs text-ink-3">{meta.label}</span>
        </div>
      )}
    </div>
  );
});
