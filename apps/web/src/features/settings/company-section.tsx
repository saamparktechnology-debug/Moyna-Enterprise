//apps/web/src/features/settings/company-section.tsx
import { useRef, useState } from 'react';
import { COMPANY_LOGO_KEY, COMPANY_LOGO_MAX_CHARS } from '@erp/contracts';
import type { Setting } from '@erp/contracts';
import { Alert } from '@/components/alert';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/lib/api-client';
import { useSettingMutations, useSettings } from './use-settings';

const LOGO_SIDE = 256;

/** Shrinks the chosen picture to fit the sidebar, so any normal logo file can be used. */
export async function logoFromFile(file: File): Promise<string> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type))
    throw new Error('Choose a PNG, JPEG or WebP image');
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, LOGO_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser cannot prepare the image');
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  // PNG keeps transparency; fall back to a lighter WebP when the PNG is still too large.
  for (const [type, quality] of [
    ['image/png', undefined],
    ['image/webp', 0.9],
    ['image/webp', 0.7],
  ] as const) {
    const url = canvas.toDataURL(type, quality);
    if (url.startsWith(`data:${type}`) && url.length <= COMPANY_LOGO_MAX_CHARS) return url;
  }
  throw new Error('That image is too detailed. Try a simpler or smaller one');
}

function LogoRow({ setting }: { setting: Setting }) {
  const { save, reset } = useSettingMutations();
  const input = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const logo = typeof setting.value === 'string' && setting.value !== '' ? setting.value : null;
  const failed = (error: unknown) =>
    setMessage({
      tone: 'error',
      text:
        error instanceof ApiError
          ? (error.details[0]?.message ?? error.message)
          : error instanceof Error
            ? error.message
            : 'The logo could not be saved',
    });

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setMessage(null);
    try {
      const value = await logoFromFile(file);
      save.mutate(
        { key: COMPANY_LOGO_KEY, value, rowVersion: setting.rowVersion },
        { onSuccess: () => setMessage({ tone: 'success', text: 'Logo saved' }), onError: failed },
      );
    } catch (error) {
      failed(error);
    }
  };

  return (
    <Card>
      <CardContent className="space-y-2 p-4">
        <p className="font-medium">{setting.label}</p>
        <p className="text-sm text-muted-foreground">{setting.description}</p>
        <div className="flex flex-wrap items-center gap-3">
          {logo ? (
            <img
              src={logo}
              alt="Current company logo"
              className="size-16 rounded-lg border object-contain"
            />
          ) : (
            <span className="text-sm text-muted-foreground">
              No logo yet. The default is shown.
            </span>
          )}
          <input
            ref={input}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            aria-label="Choose a logo image"
            className="sr-only"
            onChange={(event) => {
              void choose(event.target.files?.[0]);
              event.target.value = '';
            }}
          />
          <Button type="button" disabled={save.isPending} onClick={() => input.current?.click()}>
            {logo ? 'Change logo' : 'Upload logo'}
          </Button>
          {setting.source === 'SETTING' && setting.rowVersion !== null ? (
            <Button
              type="button"
              variant="secondary"
              disabled={reset.isPending}
              onClick={() =>
                reset.mutate(
                  { key: setting.key, rowVersion: setting.rowVersion as number },
                  {
                    onSuccess: () => setMessage({ tone: 'success', text: 'Logo removed' }),
                    onError: failed,
                  },
                )
              }
            >
              Remove logo
            </Button>
          ) : null}
        </div>
        {message ? <Alert tone={message.tone}>{message.text}</Alert> : null}
      </CardContent>
    </Card>
  );
}

function SettingRow({ setting }: { setting: Setting }) {
  const { save, reset } = useSettingMutations();
  const initial = setting.value === null ? '' : String(setting.value);
  const [draft, setDraft] = useState(initial);
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const changed = draft.trim() !== initial;
  const inputId = `setting-${setting.key}`;

  const failed = (error: unknown) =>
    setMessage({
      tone: 'error',
      text:
        error instanceof ApiError
          ? (error.details[0]?.message ?? error.message)
          : 'The setting could not be saved',
    });

  return (
    <Card>
      <CardContent className="space-y-2 p-4">
        <label htmlFor={inputId} className="block font-medium">
          {setting.label}
        </label>
        <p className="text-sm text-muted-foreground">{setting.description}</p>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            id={inputId}
            className="max-w-sm"
            value={draft}
            inputMode={setting.type === 'text' ? 'text' : 'decimal'}
            onChange={(event) => {
              setDraft(event.target.value);
              setMessage(null);
            }}
          />
          <Button
            type="button"
            disabled={!changed || draft.trim() === '' || save.isPending}
            onClick={() =>
              save.mutate(
                { key: setting.key, value: draft.trim(), rowVersion: setting.rowVersion },
                {
                  onSuccess: () => setMessage({ tone: 'success', text: 'Saved' }),
                  onError: failed,
                },
              )
            }
          >
            Save
          </Button>
          {setting.source === 'SETTING' && setting.rowVersion !== null ? (
            <Button
              type="button"
              variant="secondary"
              disabled={reset.isPending}
              onClick={() =>
                reset.mutate(
                  { key: setting.key, rowVersion: setting.rowVersion as number },
                  {
                    onSuccess: (next) => {
                      setDraft(next.value === null ? '' : String(next.value));
                      setMessage({ tone: 'success', text: 'Back to the default' });
                    },
                    onError: failed,
                  },
                )
              }
            >
              Use the default
            </Button>
          ) : null}
        </div>
        <p className="text-xs text-muted-foreground">
          {setting.source === 'SETTING'
            ? 'Saved value in use.'
            : setting.defaultValue === null
              ? 'Not set.'
              : `Default in use: ${setting.defaultValue}.`}
        </p>
        {message ? <Alert tone={message.tone}>{message.text}</Alert> : null}
      </CardContent>
    </Card>
  );
}

export function CompanySection() {
  const { data, error, isPending, refetch } = useSettings();
  if (isPending) return <LoadingState label="Loading settings…" rows={3} />;
  if (error)
    return (
      <ErrorState onRetry={refetch} retryLabel="Try again">
        {error instanceof ApiError ? error.message : 'Settings could not be loaded'}
      </ErrorState>
    );
  const group = (name: 'company' | 'approvals') => data.filter((setting) => setting.group === name);
  return (
    <div className="space-y-6">
      <section aria-label="Company details" className="space-y-3">
        <h2 className="section-title">Company details</h2>
        {group('company').map((setting) =>
          setting.key === COMPANY_LOGO_KEY ? (
            <LogoRow key={setting.key} setting={setting} />
          ) : (
            <SettingRow key={setting.key} setting={setting} />
          ),
        )}
      </section>
      <section aria-label="Approval limits" className="space-y-3">
        <h2 className="section-title">Approval limits</h2>
        {group('approvals').map((setting) => (
          <SettingRow key={setting.key} setting={setting} />
        ))}
      </section>
    </div>
  );
}
