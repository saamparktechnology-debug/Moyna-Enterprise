//apps/web/src/features/messages/messages-page.tsx
import { useState } from 'react';
import type { MessageCampaign, MessageChannel } from '@erp/contracts';
import { FileText, Inbox, ListOrdered, Search, Settings } from 'lucide-react';
import { Alert } from '@/components/alert';
import { Can } from '@/components/can';
import { SimpleTable } from '@/components/data-table/simple-table';
import { Input } from '@/components/form-field';
import { LoadingState } from '@/components/loading-state';
import { PageContainer } from '@/components/page-container';
import { PageHeader } from '@/components/page-header';
import { Select } from '@/components/select-field';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { formatWhen } from '../leads/leads-shared';
import { BulkDialog, CampaignDialog } from './bulk-dialogs';
import { InboxPanel } from './inbox-panel';
import { OptOutDialog } from './opt-out-dialog';
import { SettingsPanel } from './settings-panel';
import { TemplatesPanel } from './templates-panel';
import { useCampaigns, useMessageMutations, useMessagingStatus } from './use-messages';

const KIND_TEXT = { BULK: 'Bulk message', INVOICE: 'Invoice', RECEIPT: 'Receipt' } as const;

type MessagesTab = 'CAMPAIGNS' | 'INBOX' | 'TEMPLATES' | 'SETTINGS';

/** Messages workspace: campaigns/history, 2-way WhatsApp inbox, templates & quick replies, and settings. */
export function MessagesPage() {
  const [tab, setTab] = useState<MessagesTab>('INBOX');
  const [page, setPage] = useState(1);
  const [kindFilter, setKindFilter] = useState<'' | 'BULK' | 'INVOICE' | 'RECEIPT'>('');
  const [channelFilter, setChannelFilter] = useState<'' | MessageChannel>('');
  const [search, setSearch] = useState('');
  const [bulkOpen, setBulkOpen] = useState(false);
  const [optOutOpen, setOptOutOpen] = useState(false);
  const [opened, setOpened] = useState<MessageCampaign | null>(null);
  const [dueError, setDueError] = useState<string | null>(null);
  const status = useMessagingStatus();
  const { sendDueReminders } = useMessageMutations();
  const query = useCampaigns({
    page,
    pageSize: 15,
    ...(kindFilter ? { kind: kindFilter } : {}),
    ...(channelFilter ? { channel: channelFilter } : {}),
    ...(search.trim() ? { q: search.trim() } : {}),
  });

  return (
    <PageContainer>
      <PageHeader
        title="Messages"
        description="Invoices, receipts and bulk messages sent to customers by WhatsApp and email, and how each one went."
        actions={
          <Can permission="messages.bulk">
            <span className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => setOptOutOpen(true)}>
                Opted out
              </Button>
              <Button
                variant="secondary"
                disabled={sendDueReminders.isPending}
                onClick={async () => {
                  setDueError(null);
                  try {
                    const created = await sendDueReminders.mutateAsync(undefined);
                    setOpened(created);
                  } catch (error) {
                    setDueError(error instanceof Error ? error.message : 'Could not send due reminders.');
                  }
                }}
              >
                Send due reminders
              </Button>
              <Button onClick={() => setBulkOpen(true)}>New bulk message</Button>
            </span>
          </Can>
        }
      />

      <div
        className="flex flex-wrap gap-1 border-b pb-2"
        role="tablist"
        aria-label="Messaging workspace"
      >
        {(
          [
            { id: 'INBOX', label: 'Inbox', icon: Inbox },
            { id: 'CAMPAIGNS', label: 'Campaigns', icon: ListOrdered },
            { id: 'TEMPLATES', label: 'Templates & Replies', icon: FileText },
            { id: 'SETTINGS', label: 'Settings', icon: Settings },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
              tab === id
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {tab === 'CAMPAIGNS' ? (
        <>
          {dueError ? <Alert tone="warning">{dueError}</Alert> : null}
          {status.data && !status.data.whatsapp.configured ? (
            <Alert tone="warning">
              WhatsApp is not set up. Add WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID to the
              settings file or configure it in the Settings tab.
            </Alert>
          ) : null}
          {status.data && !status.data.email.configured ? (
            <Alert tone="warning">
              Email is not set up. Add SMTP_USER and SMTP_PASSWORD (a Google app password) to the
              settings file, then restart.
            </Alert>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                aria-label="Search campaigns"
                className="pl-8"
                placeholder="Search message, subject, or audience…"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <Select
              aria-label="Filter by type"
              value={kindFilter}
              onChange={(e) => {
                setKindFilter(e.target.value as '' | 'BULK' | 'INVOICE' | 'RECEIPT');
                setPage(1);
              }}
            >
              <option value="">All types</option>
              <option value="BULK">Bulk message</option>
              <option value="INVOICE">Invoice</option>
              <option value="RECEIPT">Receipt</option>
            </Select>
            <Select
              aria-label="Filter by channel"
              value={channelFilter}
              onChange={(e) => {
                setChannelFilter(e.target.value as '' | MessageChannel);
                setPage(1);
              }}
            >
              <option value="">All channels</option>
              <option value="WHATSAPP">WhatsApp</option>
              <option value="EMAIL">Email</option>
            </Select>
          </div>

          {query.isPending ? (
            <LoadingState label="Loading the messages…" rows={3} />
          ) : query.isError ? (
            <Alert tone="error">Could not load the messages.</Alert>
          ) : (query.data?.items.length ?? 0) === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing has been sent yet.</p>
          ) : (
            <SimpleTable
              label="Messages sent"
              rows={query.data?.items ?? []}
              getRowKey={(row) => row.id}
              columns={[
                {
                  header: 'When',
                  cell: (row) => (
                    <>
                      {formatWhen(row.createdAt)}
                      {row.createdByName ? (
                        <span className="block text-xs text-muted-foreground">
                          {row.createdByName}
                        </span>
                      ) : null}
                    </>
                  ),
                },
                {
                  header: 'What',
                  cell: (row) => (
                    <>
                      <span className="font-medium">{KIND_TEXT[row.kind]}</span>
                      <span className="block text-xs text-muted-foreground">
                        {row.channel === 'WHATSAPP' ? 'WhatsApp' : 'Email'} · {row.audience}
                      </span>
                    </>
                  ),
                },
                {
                  header: 'Message',
                  cell: (row) => <span className="line-clamp-2 max-w-72 text-sm">{row.body}</span>,
                },
                {
                  header: 'Result',
                  cell: (row) => (
                    <>
                      {row.sent} sent
                      {row.failed > 0 ? (
                        <span className="text-destructive">, {row.failed} failed</span>
                      ) : null}
                      {row.pending > 0 ? `, ${row.pending} waiting` : null}
                    </>
                  ),
                },
                {
                  header: 'Actions',
                  cell: (row) => (
                    <Button
                      variant="secondary"
                      size="sm"
                      aria-label={`Open ${KIND_TEXT[row.kind]} of ${formatWhen(row.createdAt)}`}
                      onClick={() => setOpened(row)}
                    >
                      Open
                    </Button>
                  ),
                },
              ]}
            />
          )}
          {(query.data?.totalPages ?? 0) > 1 ? (
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">
                Page {query.data?.page} of {query.data?.totalPages}
              </span>
              <span className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((value) => value - 1)}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page >= (query.data?.totalPages ?? 1)}
                  onClick={() => setPage((value) => value + 1)}
                >
                  Next
                </Button>
              </span>
            </div>
          ) : null}
        </>
      ) : null}

      {tab === 'INBOX' ? <InboxPanel /> : null}
      {tab === 'TEMPLATES' ? <TemplatesPanel /> : null}
      {tab === 'SETTINGS' ? <SettingsPanel /> : null}

      {bulkOpen ? <BulkDialog onClose={() => setBulkOpen(false)} /> : null}
      {optOutOpen ? <OptOutDialog onClose={() => setOptOutOpen(false)} /> : null}
      {opened ? <CampaignDialog campaign={opened} onClose={() => setOpened(null)} /> : null}
    </PageContainer>
  );
}
