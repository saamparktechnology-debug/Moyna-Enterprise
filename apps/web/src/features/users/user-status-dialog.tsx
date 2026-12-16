//apps/web/src/features/users/user-status-dialog.tsx
import { useState } from 'react';
import { FormField, Input } from '@/components/form-field';
import { useAuth } from '@/features/auth/auth-provider';
import type { User } from '@erp/contracts';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { ApiError } from '@/lib/api-client';
import { useUserMutations } from './use-users';

export type StatusAction = 'deactivate' | 'reactivate' | 'reset';

interface UserStatusDialogProps {
  target: { user: User; action: StatusAction } | null;
  onClose: () => void;
  onDone: (user: User, action: StatusAction, temporaryPassword?: string) => void;
}

const COPY: Record<StatusAction, { title: string; body: string; button: string }> = {
  deactivate: {
    title: 'Deactivate',
    body: 'They are signed out everywhere straight away and cannot sign in. Their history is kept. You can reactivate them later.',
    button: 'Deactivate',
  },
  reactivate: {
    title: 'Reactivate',
    body: 'They can sign in again with their existing password.',
    button: 'Reactivate',
  },
  reset: {
    title: 'Reset the password of',
    body: 'They are signed out everywhere and get a new password.',
    button: 'Reset password',
  },
};

export function UserStatusDialog({ target, onClose, onDone }: UserStatusDialogProps) {
  const { setActive, resetPassword } = useUserMutations();
  const [problem, setProblem] = useState<string | null>(null);
  const { user: me } = useAuth();
  const [password, setPassword] = useState('');
  const [mustChange, setMustChange] = useState(true);
  const pending = setActive.isPending || resetPassword.isPending;
  const typing = target?.action === 'reset' && me?.isSuperAdmin === true;

  const confirm = async () => {
    if (!target) return;
    setProblem(null);
    try {
      if (target.action === 'reset') {
        const typed = typing && password.trim() !== '' ? password : undefined;
        const { temporaryPassword } = await resetPassword.mutateAsync({
          id: target.user.id,
          password: typed,
          mustChangePassword: mustChange,
        });
        setPassword('');
        onDone(target.user, 'reset', temporaryPassword);
      } else {
        const updated = await setActive.mutateAsync({
          id: target.user.id,
          active: target.action === 'reactivate',
        });
        onDone(updated, target.action);
      }
    } catch (error) {
      setProblem(error instanceof ApiError ? error.message : 'Something went wrong. Try again.');
    }
  };

  const copy = target ? COPY[target.action] : null;
  return (
    <ConfirmDialog
      open={target !== null}
      title={`${copy?.title ?? ''} ${target?.user.fullName ?? ''}?`}
      description={copy?.body ?? ''}
      confirmLabel={copy?.button ?? 'Confirm'}
      tone={target?.action === 'deactivate' ? 'destructive' : 'default'}
      pending={pending}
      problem={problem ? { message: problem } : null}
      onConfirm={confirm}
      onClose={() => {
        setPassword('');
        setProblem(null);
        onClose();
      }}
    >
      {typing ? (
        <div className="space-y-3">
          <FormField
            label="New password (optional)"
            hint="Type a password of at least 8 characters, or leave this empty and a temporary one is made."
          >
            {(props) => (
              <Input
                {...props}
                type="text"
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            )}
          </FormField>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={mustChange}
              onChange={(event) => setMustChange(event.target.checked)}
            />
            <span>Ask them to choose their own password at their next sign-in</span>
          </label>
        </div>
      ) : null}
    </ConfirmDialog>
  );
}
