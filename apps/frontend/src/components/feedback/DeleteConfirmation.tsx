'use client';

import { useId, useState } from 'react';
import { Input } from '@/components/ui/Input';
import { ConfirmationDialog } from './ConfirmationDialog';

/**
 * Destructive confirmation. When `confirmText` is set the user must type it, which guards
 * irreversible actions like deleting a person and all of their files.
 */
export function DeleteConfirmation({
  open,
  resource,
  name,
  consequence,
  confirmText,
  pending,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  resource: string;
  name: string;
  consequence?: string;
  confirmText?: string;
  pending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const [typed, setTyped] = useState('');
  const id = useId();
  const close = () => {
    setTyped('');
    onCancel();
  };
  return (
    <ConfirmationDialog
      open={open}
      tone="danger"
      title={`Delete ${resource}?`}
      description={
        <>
          <span className="font-medium text-ink">{name}</span> will be permanently deleted. {consequence ?? 'This cannot be undone.'}
        </>
      }
      confirmLabel={`Delete ${resource}`}
      pending={pending}
      confirmDisabled={confirmText !== undefined && typed !== confirmText}
      onConfirm={onConfirm}
      onCancel={close}
    >
      {confirmText !== undefined && (
        <div className="space-y-2">
          <label htmlFor={id} className="text-sm text-ink-2">
            Type <span className="font-mono font-medium text-ink">{confirmText}</span> to confirm
          </label>
          <Input id={id} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
        </div>
      )}
    </ConfirmationDialog>
  );
}
