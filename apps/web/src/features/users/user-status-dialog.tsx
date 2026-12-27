//apps/web/src/features/users/user-status-dialog.tsx
import { useState } from 'react';
import { FormField, Input } from '@/components/form-field';
import { useAuth } from '@/features/auth/auth-provider';
import { NewPasswordSchema } from '@erp/contracts';
import type { User } from '@erp/contracts';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { ApiError } from '@/lib/api-client';
import { useUserMutations } from './use-users';

export type StatusAction = 'deactivate' | 'reactivate' | 'reset';

interface UserStatusDialogProps {
  target: { user: User; action: StatusAction } | null;
  onClose: () => void;
  onDone: (user: User, action: StatusAction) => void;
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
    title: 'Change password for',
    body: 'Set a new password for this account. Other sessions will be signed out.',
    button: 'Change password',
  },
};

export function UserStatusDialog({ target, onClose, onDone }: UserStatusDialogProps) {
  const { setActive, resetPassword } = useUserMutations();
  const [problem, setProblem] = useState<string | null>(null);
  const { user: me } = useAuth();
  const [password, setPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [mustChange, setMustChange] = useState(false);
  const pending = setActive.isPending || resetPassword.isPending;
  const isReset = target?.action === 'reset';
  const isSelf = target?.user.id === me?.id;

  const confirm = async () => {
    if (!target) return;
    setProblem(null);
    setPasswordError(null);
    try {
      if (target.action === 'reset') {
        const parsed = NewPasswordSchema.safeParse(password);
        if (!parsed.success) {
          setPasswordError(parsed.error.issues[0]?.message ?? 'Use at least 8 characters');
          return;
        }
        await resetPassword.mutateAsync({
          id: target.user.id,
          password: parsed.data,
          mustChangePassword: isSelf ? false : mustChange,
        });
        setPassword('');
        setMustChange(false);
        onDone(target.user, 'reset');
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
        setPasswordError(null);
        setMustChange(false);
        setProblem(null);
        onClose();
      }}
    >
      {isReset ? (
        <div className="space-y-3">
          <FormField
            label="New password"
            error={passwordError ?? undefined}
            hint="Type a custom password of at least 8 characters."
          >
            {(props) => (
              <Input
                {...props}
                type="text"
                autoComplete="new-password"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (passwordError) setPasswordError(null);
                }}
              />
            )}
          </FormField>
          {!isSelf ? (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={mustChange}
                onChange={(event) => setMustChange(event.target.checked)}
              />
              <span>Ask them to choose their own password at their next sign-in</span>
            </label>
          ) : null}
        </div>
      ) : null}
    </ConfirmDialog>
  );
}
