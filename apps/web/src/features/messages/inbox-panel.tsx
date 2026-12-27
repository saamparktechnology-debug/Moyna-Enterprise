import { useRef, useState } from 'react';
import type { MessageThread, ThreadStatus } from '@erp/contracts';
import {
  Check,
  CheckCheck,
  Clock,
  FileText,
  Film,
  Image as ImageIcon,
  MessageSquarePlus,
  Paperclip,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  User,
  XCircle,
} from 'lucide-react';
import { Alert } from '@/components/alert';
import { FormDialog } from '@/components/form-dialog';
import { FormField, Input } from '@/components/form-field';
import { LoadingState } from '@/components/loading-state';
import { Select } from '@/components/select-field';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { useCustomers } from '../customers/use-customers';
import { formatWhen } from '../leads/leads-shared';
import { describeError } from '../purchasing/purchasing-shared';
import type { Problem } from '../purchasing/purchasing-shared';
import { ProblemAlert } from '../payments/payments-shared';
import {
  useMessageMutations,
  useMessagingStatus,
  useQuickReplies,
  useTemplates,
  useThread,
  useThreads,
} from './use-messages';

function DeliveryTick({ status }: { status: string }) {
  if (status === 'READ') return <CheckCheck className="inline h-3.5 w-3.5 text-sky-500" aria-label="Read" />;
  if (status === 'DELIVERED')
    return <CheckCheck className="inline h-3.5 w-3.5 text-muted-foreground" aria-label="Delivered" />;
  if (status === 'SENT') return <Check className="inline h-3.5 w-3.5 text-muted-foreground" aria-label="Sent" />;
  if (status === 'FAILED') return <XCircle className="inline h-3.5 w-3.5 text-destructive" aria-label="Failed" />;
  return <Clock className="inline h-3.5 w-3.5 text-muted-foreground" aria-label="Pending" />;
}

export function InboxPanel() {
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'UNREAD' | ThreadStatus>('ALL');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [composer, setComposer] = useState('');
  const [sendAsTemplate, setSendAsTemplate] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState('');
  const [showQuickReplies, setShowQuickReplies] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);

  const messagingStatus = useMessagingStatus();
  const threadsQuery = useThreads({
    page: 1,
    pageSize: 30,
    ...(statusFilter !== 'ALL' && statusFilter !== 'UNREAD' ? { status: statusFilter } : {}),
    ...(statusFilter === 'UNREAD' ? { unreadOnly: true } : {}),
    ...(search.trim() ? { q: search.trim() } : {}),
  });
  const activeThreadQuery = useThread(selectedId);
  const quickRepliesQuery = useQuickReplies();
  const templatesQuery = useTemplates();
  const { sendThreadMessage, sendThreadMedia, updateThread } = useMessageMutations();
  const mediaInputRef = useRef<HTMLInputElement>(null);

  const handleMediaPick = async (file: File | undefined) => {
    if (!file || !selectedId) return;
    setProblem(null);
    try {
      await sendThreadMedia.mutateAsync({
        id: selectedId,
        file,
        caption: composer.trim() || undefined,
      });
      setComposer('');
    } catch (error) {
      setProblem(describeError(error));
    }
  };

  const activeThread: MessageThread | undefined = activeThreadQuery.data;
  const waConfigured = messagingStatus.data?.whatsapp.configured ?? false;

  const handleSend = async () => {
    if (!selectedId || !composer.trim()) return;
    setProblem(null);
    try {
      await sendThreadMessage.mutateAsync({
        id: selectedId,
        values: {
          kind: sendAsTemplate ? 'TEMPLATE' : 'TEXT',
          body: composer.trim(),
          ...(sendAsTemplate && selectedTemplate ? { templateName: selectedTemplate } : {}),
        },
      });
      setComposer('');
    } catch (error) {
      setProblem(describeError(error));
    }
  };

  return (
    <div className="space-y-3">
      {!waConfigured ? (
        <Alert tone="warning">
          WhatsApp is not connected yet. You can browse threads, prepare quick replies/templates,
          and connect your Meta Cloud API credentials in the Settings tab when ready.
        </Alert>
      ) : null}

      <div className="grid min-h-[560px] grid-cols-1 overflow-hidden rounded-lg border bg-card lg:grid-cols-12">
        {/* Left Pane: Conversation List */}
        <div className="flex flex-col border-b lg:col-span-4 lg:border-b-0 lg:border-r">
          <div className="space-y-2 border-b p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold">Conversations</span>
              <div className="flex items-center gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label="Refresh conversations"
                  disabled={threadsQuery.isFetching}
                  onClick={() => {
                    void threadsQuery.refetch();
                    if (selectedId) void activeThreadQuery.refetch();
                  }}
                >
                  <RefreshCw
                    className={cn(
                      'h-4 w-4',
                      (threadsQuery.isFetching || activeThreadQuery.isFetching) && 'animate-spin',
                    )}
                  />
                </Button>
                <Button size="sm" onClick={() => setNewChatOpen(true)}>
                  <MessageSquarePlus className="mr-1 h-4 w-4" />
                  New chat
                </Button>
              </div>
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                aria-label="Search conversations"
                className="pl-8"
                placeholder="Search name, phone, message…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap gap-1">
              {(['ALL', 'UNREAD', 'OPEN', 'PENDING', 'CLOSED'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={cn(
                    'rounded-md px-2 py-1 text-xs font-medium transition-colors',
                    statusFilter === tab
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted text-muted-foreground hover:text-foreground',
                  )}
                >
                  {tab === 'ALL'
                    ? 'All'
                    : tab === 'UNREAD'
                      ? 'Unread'
                      : tab[0] + tab.slice(1).toLowerCase()}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y">
            {threadsQuery.isPending ? (
              <div className="p-4">
                <LoadingState label="Loading conversations…" rows={4} />
              </div>
            ) : threadsQuery.isError ? (
              <div className="p-4">
                <ProblemAlert problem={describeError(threadsQuery.error)} />
              </div>
            ) : (threadsQuery.data?.items.length ?? 0) === 0 ? (
              <div className="p-6 text-center text-sm text-muted-foreground">
                No conversations yet. Click <strong>New chat</strong> to start one with a customer.
              </div>
            ) : (
              threadsQuery.data?.items.map((thread) => (
                <button
                  key={thread.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(thread.id);
                    setSendAsTemplate(false);
                    setSelectedTemplate('');
                    setProblem(null);
                  }}
                  className={cn(
                    'flex w-full items-start justify-between gap-2 p-3 text-left transition-colors hover:bg-muted/50',
                    selectedId === thread.id && 'bg-muted',
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium">{thread.contactName}</span>
                      {thread.windowOpen ? (
                        <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800">
                          24h open
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xs text-muted-foreground">{thread.phone}</p>
                    {thread.lastMessagePreview ? (
                      <p className="mt-1 truncate text-xs text-muted-foreground">
                        {thread.lastMessagePreview}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className="text-[11px] text-muted-foreground">
                      {formatWhen(thread.lastMessageAt)}
                    </span>
                    {thread.unreadCount > 0 ? (
                      <span className="rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-semibold text-primary-foreground">
                        {thread.unreadCount}
                      </span>
                    ) : null}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Center Pane: Message Thread & Composer */}
        <div className="flex flex-col border-b lg:col-span-5 lg:border-b-0 lg:border-r">
          {!selectedId ? (
            <div className="flex flex-1 items-center justify-center p-6 text-center text-sm text-muted-foreground">
              Select a conversation from the left or start a new chat.
            </div>
          ) : activeThreadQuery.isPending ? (
            <div className="p-4">
              <LoadingState label="Loading messages…" rows={5} />
            </div>
          ) : !activeThread ? (
            <div className="p-6 text-sm text-destructive">Could not load conversation.</div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 border-b p-3">
                <div>
                  <p className="text-sm font-semibold">{activeThread.contactName}</p>
                  <p className="text-xs text-muted-foreground">
                    {activeThread.phone} ·{' '}
                    {activeThread.windowOpen
                      ? '24h free-form window open'
                      : 'Outside 24h window — use an approved template'}
                  </p>
                </div>
                <Select
                  aria-label="Conversation status"
                  value={activeThread.status}
                  onChange={(e) =>
                    updateThread.mutate({
                      id: activeThread.id,
                      values: { status: e.target.value as ThreadStatus },
                    })
                  }
                >
                  <option value="OPEN">Open</option>
                  <option value="PENDING">Pending</option>
                  <option value="CLOSED">Closed</option>
                </Select>
              </div>

              <div className="flex-1 space-y-2 overflow-y-auto bg-muted/20 p-3">
                {(activeThread.messages?.length ?? 0) === 0 ? (
                  <p className="py-8 text-center text-xs text-muted-foreground">
                    No messages in this thread yet.
                  </p>
                ) : (
                  activeThread.messages?.map((msg) => {
                    const outbound = msg.direction === 'OUTBOUND';
                    return (
                      <div
                        key={msg.id}
                        className={cn('flex', outbound ? 'justify-end' : 'justify-start')}
                      >
                        <div
                          className={cn(
                            'max-w-[82%] rounded-lg px-3 py-2 text-sm shadow-xs',
                            outbound ? 'bg-primary text-primary-foreground' : 'border bg-background',
                          )}
                        >
                          {msg.templateName ? (
                            <span className="mb-1 block text-[10px] uppercase opacity-75">
                              Template: {msg.templateName}
                            </span>
                          ) : null}
                          {msg.kind === 'IMAGE' || msg.kind === 'VIDEO' || msg.kind === 'DOCUMENT' ? (
                            <span className="mb-1 inline-flex items-center gap-1 rounded bg-black/10 px-1.5 py-0.5 text-[10px] font-medium">
                              {msg.kind === 'IMAGE' ? (
                                <ImageIcon className="h-3 w-3" />
                              ) : msg.kind === 'VIDEO' ? (
                                <Film className="h-3 w-3" />
                              ) : (
                                <FileText className="h-3 w-3" />
                              )}
                              {msg.fileName ?? msg.kind}
                            </span>
                          ) : null}
                          <p className="whitespace-pre-wrap">{msg.body}</p>
                          <div
                            className={cn(
                              'mt-1 flex items-center justify-end gap-1 text-[10px]',
                              outbound ? 'opacity-80' : 'text-muted-foreground',
                            )}
                          >
                            <span>{formatWhen(msg.sentAt)}</span>
                            {outbound ? <DeliveryTick status={msg.status} /> : null}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="space-y-2 border-t p-3">
                {problem ? <ProblemAlert problem={problem} /> : null}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex rounded-md border bg-muted p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setSendAsTemplate(false);
                        setSelectedTemplate('');
                      }}
                      className={cn(
                        'rounded px-2 py-1 font-medium transition-colors',
                        !sendAsTemplate
                          ? 'bg-background text-foreground shadow-xs'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      Normal message
                    </button>
                    <button
                      type="button"
                      onClick={() => setSendAsTemplate(true)}
                      className={cn(
                        'rounded px-2 py-1 font-medium transition-colors',
                        sendAsTemplate
                          ? 'bg-background text-foreground shadow-xs'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      Use template
                    </button>
                  </div>
                  {!activeThread.windowOpen ? (
                    <span className="text-xs text-amber-700">
                      Outside 24h window — Meta requires an approved template
                    </span>
                  ) : null}
                </div>

                {sendAsTemplate ? (
                  (() => {
                    const sendable = (templatesQuery.data?.items ?? []).filter(
                      (tpl) => tpl.status === 'APPROVED' && tpl.name !== 'hello_world',
                    );
                    return sendable.length > 0 ? (
                      <Select
                        aria-label="Choose template"
                        value={selectedTemplate}
                        onChange={(e) => {
                          const name = e.target.value;
                          setSelectedTemplate(name);
                          const found = sendable.find((t) => t.name === name);
                          if (found) setComposer(found.body);
                        }}
                      >
                        <option value="">Choose an approved template…</option>
                        {sendable.map((tpl) => (
                          <option key={tpl.id} value={tpl.name}>
                            {tpl.name} ({tpl.purpose})
                          </option>
                        ))}
                      </Select>
                    ) : (
                      <p className="rounded border bg-muted/40 px-2.5 py-1.5 text-xs text-muted-foreground">
                        No approved templates ready to send yet. Check{' '}
                        <strong>Templates &amp; Replies → Sync Meta approvals</strong>.
                      </p>
                    );
                  })()
                ) : null}

                {showQuickReplies ? (
                  <div className="max-h-36 space-y-1 overflow-y-auto rounded-md border bg-muted/30 p-2">
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span>Quick Replies</span>
                      <button
                        type="button"
                        className="text-muted-foreground hover:text-foreground"
                        onClick={() => setShowQuickReplies(false)}
                      >
                        Close
                      </button>
                    </div>
                    {(quickRepliesQuery.data?.items.length ?? 0) === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        No quick replies yet — add them in the Templates &amp; Replies tab.
                      </p>
                    ) : (
                      quickRepliesQuery.data?.items.map((qr) => (
                        <button
                          key={qr.id}
                          type="button"
                          onClick={() => {
                            setComposer(qr.body);
                            setShowQuickReplies(false);
                          }}
                          className="block w-full rounded px-2 py-1 text-left text-xs hover:bg-muted"
                        >
                          <span className="font-medium">{qr.title}</span>
                          {qr.shortcut ? (
                            <span className="ml-1.5 text-muted-foreground">{qr.shortcut}</span>
                          ) : null}
                        </button>
                      ))
                    )}
                  </div>
                ) : null}

                <div className="flex items-end gap-2">
                  <Textarea
                    rows={2}
                    aria-label="Reply message"
                    placeholder={
                      waConfigured
                        ? 'Type a WhatsApp reply…'
                        : 'WhatsApp not connected yet (configure in Settings)'
                    }
                    value={composer}
                    onChange={(e) => setComposer(e.target.value)}
                  />
                  <div className="flex flex-col gap-1">
                    <input
                      ref={mediaInputRef}
                      type="file"
                      className="hidden"
                      accept="image/*,video/*,application/pdf"
                      onChange={(e) => {
                        void handleMediaPick(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                    <div className="flex gap-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        aria-label="Attach image, video, or PDF"
                        title="Attach image, video, or PDF"
                        disabled={!waConfigured || sendThreadMedia.isPending}
                        onClick={() => mediaInputRef.current?.click()}
                      >
                        <Paperclip className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        aria-label="Quick replies"
                        onClick={() => setShowQuickReplies((v) => !v)}
                      >
                        <Sparkles className="h-4 w-4" />
                      </Button>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      disabled={!composer.trim() || sendThreadMessage.isPending || !waConfigured}
                      onClick={handleSend}
                    >
                      <Send className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Right Pane: Customer Context */}
        <div className="p-3 lg:col-span-3">
          <div className="flex items-center gap-2 border-b pb-2 text-sm font-semibold">
            <User className="h-4 w-4" />
            Customer Context
          </div>
          {!activeThread ? (
            <p className="mt-3 text-xs text-muted-foreground">
              Open a conversation to see customer balance, opt-out status, and 24h session state.
            </p>
          ) : (
            <dl className="mt-3 space-y-2.5 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">Contact</dt>
                <dd className="font-medium">{activeThread.contactName}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Phone</dt>
                <dd>{activeThread.phone}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">24h Service Window</dt>
                <dd>
                  <StatusBadge
                    status={activeThread.windowOpen ? 'SENT' : 'PENDING'}
                    label={activeThread.windowOpen ? 'Open (free-form)' : 'Expired (template only)'}
                  />
                </dd>
              </div>
              {activeThread.customerDue !== undefined && activeThread.customerDue !== null ? (
                <div>
                  <dt className="text-xs text-muted-foreground">Outstanding Due</dt>
                  <dd className="font-semibold">Rs. {activeThread.customerDue.toFixed(2)}</dd>
                </div>
              ) : null}
              {activeThread.optedOut !== undefined ? (
                <div>
                  <dt className="text-xs text-muted-foreground">Bulk Opt-out</dt>
                  <dd>{activeThread.optedOut ? 'Opted out' : 'Subscribed'}</dd>
                </div>
              ) : null}
            </dl>
          )}
        </div>
      </div>

      {newChatOpen ? (
        <NewChatDialog
          onClose={() => setNewChatOpen(false)}
          onStarted={(thread) => {
            setSelectedId(thread.id);
            setNewChatOpen(false);
          }}
        />
      ) : null}
    </div>
  );
}

function NewChatDialog({
  onClose,
  onStarted,
}: {
  onClose: () => void;
  onStarted: (thread: MessageThread) => void;
}) {
  const [search, setSearch] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [phone, setPhone] = useState('');
  const [contactName, setContactName] = useState('');
  const [problem, setProblem] = useState<Problem | null>(null);
  const customers = useCustomers({ page: 1, pageSize: 8, search: search.trim(), kycStatus: '' });
  const { startThread } = useMessageMutations();

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setProblem(null);
    try {
      const thread = await startThread.mutateAsync(
        customerId
          ? { customerId }
          : { phone: phone.trim(), ...(contactName.trim() ? { contactName: contactName.trim() } : {}) },
      );
      onStarted(thread);
    } catch (error) {
      setProblem(describeError(error));
    }
  };

  return (
    <FormDialog
      open
      title="Start conversation"
      description="Choose an existing customer or enter a phone number."
      submitLabel="Open chat"
      saving={startThread.isPending}
      onClose={onClose}
      onSubmit={submit}
    >
      {problem ? <ProblemAlert problem={problem} /> : null}
      <FormField label="Search customer">
        {(props) => (
          <Input
            {...props}
            placeholder="Name or phone…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        )}
      </FormField>
      <div className="max-h-40 space-y-1 overflow-y-auto rounded-md border p-2">
        {customers.data?.items.map((c) => (
          <label key={c.id} className="flex cursor-pointer items-center gap-2 text-sm">
            <input
              type="radio"
              name="chat-customer"
              checked={customerId === c.id}
              onChange={() => setCustomerId(c.id)}
            />
            <span>{c.name}</span>
            <span className="text-xs text-muted-foreground">{c.phone}</span>
          </label>
        ))}
      </div>
      {!customerId ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Or enter phone">
            {(props) => (
              <Input
                {...props}
                placeholder="9876543210"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            )}
          </FormField>
          <FormField label="Contact name">
            {(props) => (
              <Input
                {...props}
                placeholder="Optional name"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
              />
            )}
          </FormField>
        </div>
      ) : null}
    </FormDialog>
  );
}
