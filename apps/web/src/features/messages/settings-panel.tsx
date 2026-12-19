import { useState } from 'react';
import { Check, Copy, Mail, PlugZap, Save } from 'lucide-react';
import { Alert } from '@/components/alert';
import { FormField, Input } from '@/components/form-field';
import { LoadingState } from '@/components/loading-state';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { describeError } from '../purchasing/purchasing-shared';
import type { Problem } from '../purchasing/purchasing-shared';
import { ProblemAlert } from '../payments/payments-shared';
import { useMessageMutations, useMessagingSettings } from './use-messages';

interface SettingsFormState {
  whatsappEnabled: boolean;
  phoneNumberId: string;
  wabaId: string;
  accessToken: string;
  appSecret: string;
  verifyToken: string;
  countryCode: string;
  templateLanguage: string;
  defaultTemplateName: string;
  invoiceTemplateName: string;
  receiptTemplateName: string;
  reminderTemplateName: string;
  autoSendInvoicePdf: boolean;
  autoSendReceiptPdf: boolean;
  autoSendDueReminder: boolean;
}

export function SettingsPanel() {
  const settings = useMessagingSettings();
  const { updateSettings, testConnection } = useMessageMutations();

  const [draft, setDraft] = useState<Partial<SettingsFormState>>({});
  const [copied, setCopied] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);

  if (settings.isPending) return <LoadingState label="Loading messaging settings…" rows={4} />;

  const s = settings.data;
  const form: SettingsFormState = {
    whatsappEnabled: draft.whatsappEnabled ?? s?.whatsappEnabled ?? false,
    phoneNumberId: draft.phoneNumberId ?? s?.phoneNumberId ?? '',
    wabaId: draft.wabaId ?? s?.wabaId ?? '',
    accessToken: draft.accessToken ?? s?.accessTokenMasked ?? '',
    appSecret: draft.appSecret ?? '',
    verifyToken: draft.verifyToken ?? s?.verifyToken ?? '',
    countryCode: draft.countryCode ?? s?.countryCode ?? '91',
    templateLanguage: draft.templateLanguage ?? s?.templateLanguage ?? 'en',
    defaultTemplateName: draft.defaultTemplateName ?? s?.defaultTemplateName ?? '',
    invoiceTemplateName: draft.invoiceTemplateName ?? s?.invoiceTemplateName ?? '',
    receiptTemplateName: draft.receiptTemplateName ?? s?.receiptTemplateName ?? '',
    reminderTemplateName: draft.reminderTemplateName ?? s?.reminderTemplateName ?? '',
    autoSendInvoicePdf: draft.autoSendInvoicePdf ?? s?.autoSendInvoicePdf ?? true,
    autoSendReceiptPdf: draft.autoSendReceiptPdf ?? s?.autoSendReceiptPdf ?? true,
    autoSendDueReminder: draft.autoSendDueReminder ?? s?.autoSendDueReminder ?? false,
  };

  const setField = <K extends keyof SettingsFormState>(key: K, value: SettingsFormState[K]) =>
    setDraft((prev) => ({ ...prev, [key]: value }));

  const webhookUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/messages/webhook`
      : '/api/messages/webhook';

  const save = async () => {
    setProblem(null);
    setSavedMsg(null);
    try {
      await updateSettings.mutateAsync({
        whatsappEnabled: form.whatsappEnabled,
        phoneNumberId: form.phoneNumberId.trim() || null,
        wabaId: form.wabaId.trim() || null,
        ...(form.accessToken.trim() && !form.accessToken.includes('••••')
          ? { accessToken: form.accessToken.trim() }
          : {}),
        ...(form.appSecret.trim() ? { appSecret: form.appSecret.trim() } : {}),
        verifyToken: form.verifyToken.trim() || null,
        countryCode: form.countryCode.trim() || '91',
        templateLanguage: form.templateLanguage.trim() || 'en',
        defaultTemplateName: form.defaultTemplateName.trim() || null,
        invoiceTemplateName: form.invoiceTemplateName.trim() || null,
        receiptTemplateName: form.receiptTemplateName.trim() || null,
        reminderTemplateName: form.reminderTemplateName.trim() || null,
        autoSendInvoicePdf: form.autoSendInvoicePdf,
        autoSendReceiptPdf: form.autoSendReceiptPdf,
        autoSendDueReminder: form.autoSendDueReminder,
      });
      setSavedMsg('Messaging settings saved.');
      setDraft({});
    } catch (error) {
      setProblem(describeError(error));
    }
  };

  const runTest = async () => {
    setProblem(null);
    setTestResult(null);
    try {
      const res = await testConnection.mutateAsync();
      setTestResult(res);
    } catch (error) {
      setProblem(describeError(error));
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-4 rounded-lg border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
          <div>
            <h2 className="text-base font-semibold">WhatsApp Cloud API (Meta)</h2>
            <p className="text-xs text-muted-foreground">
              Connect your Meta WhatsApp Business account whenever ready. Leave disabled until
              credentials are added.
            </p>
          </div>
          <StatusBadge
            status={s?.whatsappEnabled && s?.hasAccessToken ? 'SENT' : 'PENDING'}
            label={s?.whatsappEnabled && s?.hasAccessToken ? 'Connected' : 'Not connected yet'}
          />
        </div>

        {problem ? <ProblemAlert problem={problem} /> : null}
        {savedMsg ? <Alert tone="info">{savedMsg}</Alert> : null}
        {testResult ? (
          <Alert tone={testResult.ok ? 'info' : 'warning'}>{testResult.message}</Alert>
        ) : null}

        <label className="flex items-center gap-2 text-sm font-medium">
          <input
            type="checkbox"
            checked={form.whatsappEnabled}
            onChange={(e) => setField('whatsappEnabled', e.target.checked)}
          />
          Enable WhatsApp Cloud API for this branch
        </label>

        <div className="rounded-md bg-muted/40 p-3 text-xs">
          <div className="font-medium">Webhook Callback URL (paste in Meta App Dashboard)</div>
          <div className="mt-1 flex items-center gap-2">
            <code className="flex-1 truncate rounded border bg-background px-2 py-1 font-mono">
              {webhookUrl}
            </code>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => {
                navigator.clipboard?.writeText(webhookUrl);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            </Button>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Phone Number ID">
            {(props) => (
              <Input
                {...props}
                placeholder="e.g. 123456789012345"
                value={form.phoneNumberId}
                onChange={(e) => setField('phoneNumberId', e.target.value)}
              />
            )}
          </FormField>
          <FormField label="WhatsApp Business Account ID (WABA)">
            {(props) => (
              <Input
                {...props}
                placeholder="Optional WABA ID"
                value={form.wabaId}
                onChange={(e) => setField('wabaId', e.target.value)}
              />
            )}
          </FormField>
          <FormField label="Permanent Access Token">
            {(props) => (
              <Input
                {...props}
                type="password"
                placeholder={s?.hasAccessToken ? 'Saved (paste new to replace)' : 'EAAG...'}
                value={form.accessToken}
                onChange={(e) => setField('accessToken', e.target.value)}
              />
            )}
          </FormField>
          <FormField label="Webhook Verify Token">
            {(props) => (
              <Input
                {...props}
                placeholder="Any secret string you set in Meta"
                value={form.verifyToken}
                onChange={(e) => setField('verifyToken', e.target.value)}
              />
            )}
          </FormField>
          <FormField label="Meta App Secret (optional signature check)">
            {(props) => (
              <Input
                {...props}
                type="password"
                placeholder={s?.hasAppSecret ? 'Saved (paste new to replace)' : 'Optional'}
                value={form.appSecret}
                onChange={(e) => setField('appSecret', e.target.value)}
              />
            )}
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Country code">
              {(props) => (
                <Input
                  {...props}
                  value={form.countryCode}
                  onChange={(e) => setField('countryCode', e.target.value)}
                />
              )}
            </FormField>
            <FormField label="Template language">
              {(props) => (
                <Input
                  {...props}
                  value={form.templateLanguage}
                  onChange={(e) => setField('templateLanguage', e.target.value)}
                />
              )}
            </FormField>
          </div>
        </div>

        <div className="border-t pt-3">
          <p className="mb-2 text-xs font-semibold text-muted-foreground">
            Fallback Template Names (outside 24h window)
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="General template">
              {(props) => (
                <Input
                  {...props}
                  placeholder="moyna_general_update"
                  value={form.defaultTemplateName}
                  onChange={(e) => setField('defaultTemplateName', e.target.value)}
                />
              )}
            </FormField>
            <FormField label="Invoice template">
              {(props) => (
                <Input
                  {...props}
                  placeholder="moyna_invoice_share"
                  value={form.invoiceTemplateName}
                  onChange={(e) => setField('invoiceTemplateName', e.target.value)}
                />
              )}
            </FormField>
            <FormField label="Receipt template">
              {(props) => (
                <Input
                  {...props}
                  placeholder="moyna_receipt_share"
                  value={form.receiptTemplateName}
                  onChange={(e) => setField('receiptTemplateName', e.target.value)}
                />
              )}
            </FormField>
            <FormField label="Reminder template">
              {(props) => (
                <Input
                  {...props}
                  placeholder="moyna_payment_reminder"
                  value={form.reminderTemplateName}
                  onChange={(e) => setField('reminderTemplateName', e.target.value)}
                />
              )}
            </FormField>
          </div>
        </div>

        <div className="border-t pt-3">
          <p className="mb-2 text-xs font-semibold text-muted-foreground">
            Automatic WhatsApp PDF &amp; Due Alerts (runs when WhatsApp is connected)
          </p>
          <div className="space-y-2 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.autoSendInvoicePdf}
                onChange={(e) => setField('autoSendInvoicePdf', e.target.checked)}
              />
              Auto-send customer Invoice PDF on WhatsApp when an invoice is issued
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.autoSendReceiptPdf}
                onChange={(e) => setField('autoSendReceiptPdf', e.target.checked)}
              />
              Auto-send Payment Receipt PDF on WhatsApp when a payment is recorded
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.autoSendDueReminder}
                onChange={(e) => setField('autoSendDueReminder', e.target.checked)}
              />
              Enable scheduled due-balance reminders on WhatsApp
            </label>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 pt-2">
          <Button type="button" disabled={updateSettings.isPending} onClick={save}>
            <Save className="mr-1.5 h-4 w-4" />
            Save settings
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={testConnection.isPending}
            onClick={runTest}
          >
            <PlugZap className="mr-1.5 h-4 w-4" />
            Test connection
          </Button>
        </div>
      </div>

      <div className="flex items-center justify-between rounded-lg border bg-card p-5">
        <div className="flex items-center gap-3">
          <Mail className="h-5 w-5 text-muted-foreground" />
          <div>
            <h3 className="text-sm font-semibold">Email (SMTP)</h3>
            <p className="text-xs text-muted-foreground">
              {s?.emailConfigured
                ? `Configured via server .env (${s.emailFrom ?? 'SMTP'})`
                : 'Not configured in server .env'}
            </p>
          </div>
        </div>
        <StatusBadge
          status={s?.emailConfigured ? 'SENT' : 'PENDING'}
          label={s?.emailConfigured ? 'Active' : 'Unconfigured'}
        />
      </div>
    </div>
  );
}
