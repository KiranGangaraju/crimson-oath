'use client';

import { Camera, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { AVATAR_FILE_TYPES, UPLOAD_LIMITS, fileExtension, formatBytes, type CurrentUser } from '@vellum/shared';
import { ConfirmationDialog } from '@/components/feedback/ConfirmationDialog';
import { useToast } from '@/components/feedback/Toast';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/features/auth/AuthProvider';
import { api, uploadWithProgress } from '@/lib/api/client';
import { errorMessage } from '@/lib/api/errors';

const ACCEPT = AVATAR_FILE_TYPES.map((t) => `.${t.extension}`).join(',');

export function AvatarEditor() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const upload = async (file: File | undefined) => {
    if (input.current) input.current.value = '';
    if (!file || busy) return;
    if (!AVATAR_FILE_TYPES.some((t) => t.extension === fileExtension(file.name))) return toast.error('Use a PNG, JPEG or WebP image');
    if (file.size > UPLOAD_LIMITS.avatarMaxBytes) return toast.error(`Images must be ${formatBytes(UPLOAD_LIMITS.avatarMaxBytes)} or smaller`);
    setBusy(true);
    try {
      const form = new FormData();
      form.append('file', file);
      setUser(await uploadWithProgress<CurrentUser>('/profile/avatar', form, { method: 'PUT' }));
      toast.success('Photo updated');
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      setUser(await api.delete<CurrentUser>('/profile/avatar'));
      toast.success('Photo removed');
      setConfirmRemove(false);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex items-center gap-5">
      <Avatar name={user.fullName} src={user.avatarUrl} size="xl" />
      <div className="space-y-2">
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" icon={<Camera className="size-4" />} loading={busy} onClick={() => input.current?.click()}>
            {user.avatarUrl ? 'Replace photo' : 'Upload photo'}
          </Button>
          {user.avatarUrl && (
            <Button variant="ghost" size="sm" icon={<Trash2 className="size-4" />} disabled={busy} onClick={() => setConfirmRemove(true)}>
              Remove
            </Button>
          )}
        </div>
        <p className="text-xs text-ink-3">PNG, JPEG or WebP, up to {formatBytes(UPLOAD_LIMITS.avatarMaxBytes)}.</p>
        <input ref={input} type="file" accept={ACCEPT} hidden onChange={(e) => void upload(e.target.files?.[0])} aria-label="Choose a profile photo" />
      </div>
      <ConfirmationDialog
        open={confirmRemove}
        title="Remove your photo?"
        description="Your initials will be shown instead."
        confirmLabel="Remove photo"
        tone="danger"
        pending={busy}
        onConfirm={() => void remove()}
        onCancel={() => setConfirmRemove(false)}
      />
    </div>
  );
}
