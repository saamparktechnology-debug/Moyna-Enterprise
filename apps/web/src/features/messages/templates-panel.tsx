import { useEffect, useRef, useState } from 'react';
import type {
  MessageTemplate,
  MessageTemplateKey,
  QuickReply,
  TemplateHeaderType,
} from '@erp/contracts';
import {
  FileText,
  Film,
  Image as ImageIcon,
  Paperclip,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { SimpleTable } from '@/components/data-table/simple-table';
import { FormDialog } from '@/components/form-dialog';
import { FormField, Input } from '@/components/form-field';
import { LoadingState } from '@/components/loading-state';
import { Select } from '@/components/select-field';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/input';
import { describeError } from '../purchasing/purchasing-shared';
import type { Problem } from '../purchasing/purchasing-shared';
import { ProblemAlert } from '../payments/payments-shared';
import {
  useMessageMutations,
  useMessagingStatus,
  useQuickReplies,
  useTemplates,
} from './use-messages';

export function TemplatesPanel() {
  const status = useMessagingStatus();
  const templates = useTemplates();
  const quickReplies = useQuickReplies();
  const {
    loadPresetTemplates,
    loadPresetQuickReplies,
    syncTemplates,
    submitTemplate,
    deleteTemplate,
    deleteQuickReply,
  } = useMessageMutations();
  const [syncProblem, setSyncProblem] = useState<Problem | null>(null);
  const autoSyncedRef = useRef(false);

  const [editingTemplate, setEditingTemplate] = useState<MessageTemplate | 'new' | null>(null);
  const [editingReply, setEditingReply] = useState<QuickReply | 'new' | null>(null);

  // Automatically sync Meta approvals once when opening the tab if any template is PENDING.
  useEffect(() => {
    if (autoSyncedRef.current) return;
    if (!status.data?.whatsapp.configured) return;
    const hasPending = (templates.data?.items ?? []).some((t) => t.status === 'PENDING');
    if (!hasPending) return;
    autoSyncedRef.current = true;
    void syncTemplates.mutateAsync().catch(() => {});
  }, [status.data?.whatsapp.configured, templates.data?.items, syncTemplates]);

  return (
    <div className="space-y-8">
      {/* Section 1: WhatsApp Templates */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <FileText className="h-4 w-4" />
              WhatsApp Message Templates
            </h2>
            <p className="text-xs text-muted-foreground">
              Templates start as Draft, move to Pending when submitted to Meta, and automatically
              flip to Approved or Rejected via webhook &amp; background sync.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={syncTemplates.isPending}
              onClick={async () => {
                setSyncProblem(null);
                try {
                  await syncTemplates.mutateAsync();
                } catch (error) {
                  setSyncProblem(describeError(error));
                }
              }}
            >
              <RefreshCw
                className={`mr-1 h-4 w-4 ${syncTemplates.isPending ? 'animate-spin' : ''}`}
              />
              Sync Meta approvals
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={loadPresetTemplates.isPending}
              onClick={() => loadPresetTemplates.mutate()}
            >
              Load dealership presets
            </Button>
            <Button size="sm" onClick={() => setEditingTemplate('new')}>
              <Plus className="mr-1 h-4 w-4" />
              New template
            </Button>
          </div>
        </div>
        {syncProblem ? <ProblemAlert problem={syncProblem} /> : null}

        {templates.isPending ? (
          <LoadingState label="Loading templates…" rows={3} />
        ) : (templates.data?.items.length ?? 0) === 0 ? (
          <p className="rounded-md border p-4 text-sm text-muted-foreground">
            No templates saved yet. Click <strong>Load dealership presets</strong> to add starter
            templates for invoices, receipts, and payment reminders.
          </p>
        ) : (
          <SimpleTable
            label="WhatsApp templates"
            rows={templates.data?.items ?? []}
            getRowKey={(row) => row.id}
            columns={[
              {
                header: 'Template',
                cell: (row) => (
                  <>
                    <span className="font-mono text-xs font-semibold">{row.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {row.purpose} · {row.category} · {row.language}
                      {row.headerType && row.headerType !== 'NONE'
                        ? ` · ${row.headerType} header`
                        : ''}
                    </span>
                  </>
                ),
              },
              {
                header: 'Body',
                cell: (row) => <span className="line-clamp-2 max-w-md text-xs">{row.body}</span>,
              },
              {
                header: 'Status',
                cell: (row) => (
                  <>
                    <StatusBadge
                      status={
                        row.status === 'APPROVED'
                          ? 'SENT'
                          : row.status === 'REJECTED'
                            ? 'FAILED'
                            : 'PENDING'
                      }
                      label={row.status}
                    />
                    {row.rejectionReason && row.rejectionReason !== 'NONE' ? (
                      <span className="mt-1 block max-w-48 text-xs text-destructive">
                        {row.rejectionReason}
                      </span>
                    ) : null}
                  </>
                ),
              },
              {
                header: 'Actions',
                cell: (row) => (
                  <span className="flex gap-1.5">
                    {row.status === 'DRAFT' || row.status === 'REJECTED' ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        title="Submit to Meta for approval"
                        disabled={submitTemplate.isPending}
                        onClick={async () => {
                          setSyncProblem(null);
                          try {
                            await submitTemplate.mutateAsync(row.id);
                          } catch (error) {
                            setSyncProblem(describeError(error));
                          }
                        }}
                      >
                        <Send className="mr-1 h-3.5 w-3.5" />
                        Submit
                      </Button>
                    ) : null}
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setEditingTemplate(row)}
                    >
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Delete ${row.name}`}
                      onClick={() => deleteTemplate.mutate(row.id)}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </span>
                ),
              },
            ]}
          />
        )}
      </section>

      {/* Section 2: Quick Replies */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <Sparkles className="h-4 w-4" />
              Quick Replies
            </h2>
            <p className="text-xs text-muted-foreground">
              Saved snippets staff can insert into Inbox conversations in one click.
            </p>
          </div>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={loadPresetQuickReplies.isPending}
              onClick={() => loadPresetQuickReplies.mutate()}
            >
              Load presets
            </Button>
            <Button size="sm" onClick={() => setEditingReply('new')}>
              <Plus className="mr-1 h-4 w-4" />
              New quick reply
            </Button>
          </div>
        </div>

        {quickReplies.isPending ? (
          <LoadingState label="Loading quick replies…" rows={3} />
        ) : (quickReplies.data?.items.length ?? 0) === 0 ? (
          <p className="rounded-md border p-4 text-sm text-muted-foreground">
            No quick replies yet. Click <strong>Load presets</strong> to add showroom timings,
            document checklists, and warranty replies.
          </p>
        ) : (
          <SimpleTable
            label="Quick replies"
            rows={quickReplies.data?.items ?? []}
            getRowKey={(row) => row.id}
            columns={[
              {
                header: 'Title',
                cell: (row) => (
                  <>
                    <span className="font-medium">{row.title}</span>
                    {row.shortcut ? (
                      <span className="ml-2 rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
                        {row.shortcut}
                      </span>
                    ) : null}
                  </>
                ),
              },
              { header: 'Category', cell: (row) => row.category },
              {
                header: 'Message',
                cell: (row) => <span className="line-clamp-2 max-w-md text-xs">{row.body}</span>,
              },
              {
                header: 'Actions',
                cell: (row) => (
                  <span className="flex gap-1.5">
                    <Button size="sm" variant="secondary" onClick={() => setEditingReply(row)}>
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Delete ${row.title}`}
                      onClick={() => deleteQuickReply.mutate(row.id)}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </span>
                ),
              },
            ]}
          />
        )}
      </section>

      {editingTemplate ? (
        <TemplateDialog
          initial={editingTemplate === 'new' ? null : editingTemplate}
          onClose={() => setEditingTemplate(null)}
        />
      ) : null}

      {editingReply ? (
        <QuickReplyDialog
          initial={editingReply === 'new' ? null : editingReply}
          onClose={() => setEditingReply(null)}
        />
      ) : null}
    </div>
  );
}

function TemplateDialog({
  initial,
  onClose,
}: {
  initial: MessageTemplate | null;
  onClose: () => void;
}) {
  const { createTemplate, updateTemplate, uploadTemplateMedia } = useMessageMutations();
  const [name, setName] = useState(initial?.name ?? '');
  const [purpose, setPurpose] = useState<MessageTemplateKey>(initial?.purpose ?? 'GENERAL');
  const [category, setCategory] = useState<'UTILITY' | 'MARKETING' | 'AUTHENTICATION'>(
    initial?.category ?? 'UTILITY',
  );
  const [language, setLanguage] = useState(initial?.language ?? 'en');
  const [headerType, setHeaderType] = useState<TemplateHeaderType>(
    initial?.headerType ?? (initial?.headerText ? 'TEXT' : 'NONE'),
  );
  const [headerText, setHeaderText] = useState(initial?.headerText ?? '');
  const [headerMediaUrl, setHeaderMediaUrl] = useState(initial?.headerMediaUrl ?? '');
  const [headerFileName, setHeaderFileName] = useState(initial?.headerFileName ?? '');
  const [body, setBody] = useState(initial?.body ?? '');
  const [footerText, setFooterText] = useState(initial?.footerText ?? '');
  const [problem, setProblem] = useState<Problem | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFilePick = async (file: File | undefined) => {
    if (!file) return;
    setProblem(null);
    try {
      const uploaded = await uploadTemplateMedia.mutateAsync(file);
      setHeaderMediaUrl(uploaded.mediaUrl);
      setHeaderFileName(uploaded.fileName);
    } catch (error) {
      setProblem(describeError(error));
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setProblem(null);
    const payload = {
      name: name.trim(),
      purpose,
      category,
      language: language.trim() || 'en',
      headerType,
      headerText: headerType === 'TEXT' ? headerText.trim() || null : null,
      headerMediaUrl:
        headerType !== 'NONE' && headerType !== 'TEXT' ? headerMediaUrl.trim() || null : null,
      headerFileName:
        headerType !== 'NONE' && headerType !== 'TEXT' ? headerFileName.trim() || null : null,
      body: body.trim(),
      footerText: footerText.trim() || null,
      isDefault: initial?.isDefault ?? false,
    };
    try {
      if (initial) await updateTemplate.mutateAsync({ id: initial.id, values: payload });
      else await createTemplate.mutateAsync(payload);
      onClose();
    } catch (error) {
      setProblem(describeError(error));
    }
  };

  const acceptForHeader =
    headerType === 'IMAGE'
      ? 'image/jpeg,image/png'
      : headerType === 'VIDEO'
        ? 'video/mp4'
        : 'application/pdf';

  return (
    <FormDialog
      open
      title={initial ? 'Edit template' : 'New WhatsApp template'}
      description="Saved as Draft automatically; submit to Meta for approval when ready. Note: variables like {{1}} cannot be at the start or end."
      submitLabel="Save draft"
      saving={createTemplate.isPending || updateTemplate.isPending || uploadTemplateMedia.isPending}
      onClose={onClose}
      onSubmit={submit}
    >
      {problem ? <ProblemAlert problem={problem} /> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Template name" required>
          {(props) => (
            <Input
              {...props}
              placeholder="moyna_festival_offer"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          )}
        </FormField>
        <FormField label="Purpose">
          {(props) => (
            <Select
              {...props}
              value={purpose}
              onChange={(e) => setPurpose(e.target.value as MessageTemplateKey)}
            >
              <option value="GENERAL">General</option>
              <option value="INVOICE">Invoice</option>
              <option value="RECEIPT">Receipt</option>
              <option value="REMINDER">Reminder</option>
            </Select>
          )}
        </FormField>
        <FormField label="Category">
          {(props) => (
            <Select
              {...props}
              value={category}
              onChange={(e) =>
                setCategory(e.target.value as 'UTILITY' | 'MARKETING' | 'AUTHENTICATION')
              }
            >
              <option value="UTILITY">Utility</option>
              <option value="MARKETING">Marketing</option>
              <option value="AUTHENTICATION">Authentication</option>
            </Select>
          )}
        </FormField>
        <FormField label="Language">
          {(props) => (
            <Input {...props} value={language} onChange={(e) => setLanguage(e.target.value)} />
          )}
        </FormField>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Header attachment / type">
          {(props) => (
            <Select
              {...props}
              value={headerType}
              onChange={(e) => setHeaderType(e.target.value as TemplateHeaderType)}
            >
              <option value="NONE">None</option>
              <option value="TEXT">Text header</option>
              <option value="IMAGE">Image (JPG / PNG)</option>
              <option value="VIDEO">Video (MP4)</option>
              <option value="DOCUMENT">Document / File (PDF)</option>
            </Select>
          )}
        </FormField>
        {headerType === 'TEXT' ? (
          <FormField label="Header text">
            {(props) => (
              <Input
                {...props}
                placeholder="Moyna Enterprise"
                value={headerText}
                onChange={(e) => setHeaderText(e.target.value)}
              />
            )}
          </FormField>
        ) : headerType !== 'NONE' ? (
          <FormField label={`Attach ${headerType.toLowerCase()} or paste URL`}>
            {(props) => (
              <div className="flex gap-2">
                <Input
                  {...props}
                  placeholder="https://… or upload →"
                  value={headerMediaUrl}
                  onChange={(e) => setHeaderMediaUrl(e.target.value)}
                />
                <input
                  ref={fileRef}
                  type="file"
                  className="hidden"
                  accept={acceptForHeader}
                  onChange={(e) => void handleFilePick(e.target.files?.[0])}
                />
                <Button
                  type="button"
                  variant="secondary"
                  disabled={uploadTemplateMedia.isPending}
                  onClick={() => fileRef.current?.click()}
                >
                  <Paperclip className="mr-1 h-4 w-4" />
                  {uploadTemplateMedia.isPending ? 'Uploading…' : 'Attach'}
                </Button>
              </div>
            )}
          </FormField>
        ) : null}
      </div>
      {headerType !== 'NONE' && headerType !== 'TEXT' && headerFileName ? (
        <p className="text-xs text-muted-foreground">Attached: {headerFileName}</p>
      ) : null}

      <FormField label="Body" required>
        {(props) => (
          <Textarea
            {...props}
            rows={4}
            placeholder="Hello, {{1}} Thank you for choosing Moyna Enterprise."
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
        )}
      </FormField>
      <FormField label="Footer (optional)">
        {(props) => (
          <Input
            {...props}
            placeholder="Moyna Enterprise"
            value={footerText}
            onChange={(e) => setFooterText(e.target.value)}
          />
        )}
      </FormField>

      {body.trim() || headerType !== 'NONE' ? (
        <div className="rounded-md border bg-muted/30 p-3 text-xs">
          <div className="mb-1.5 font-semibold text-muted-foreground">WhatsApp Preview</div>
          <div className="max-w-sm space-y-1 rounded-lg border bg-background p-2.5 shadow-xs">
            {headerType === 'TEXT' && headerText ? (
              <div className="font-semibold">{headerText}</div>
            ) : headerType === 'IMAGE' ? (
              <div className="flex items-center gap-1.5 rounded bg-muted px-2 py-1.5 text-muted-foreground">
                <ImageIcon className="h-4 w-4" />
                <span>{headerFileName || 'Image attachment'}</span>
              </div>
            ) : headerType === 'VIDEO' ? (
              <div className="flex items-center gap-1.5 rounded bg-muted px-2 py-1.5 text-muted-foreground">
                <Film className="h-4 w-4" />
                <span>{headerFileName || 'Video attachment'}</span>
              </div>
            ) : headerType === 'DOCUMENT' ? (
              <div className="flex items-center gap-1.5 rounded bg-muted px-2 py-1.5 text-muted-foreground">
                <FileText className="h-4 w-4" />
                <span>{headerFileName || 'PDF Document attachment'}</span>
              </div>
            ) : null}
            <p className="whitespace-pre-wrap text-sm">{body || 'Template body…'}</p>
            {footerText ? <div className="text-[11px] text-muted-foreground">{footerText}</div> : null}
          </div>
        </div>
      ) : null}
    </FormDialog>
  );
}

function QuickReplyDialog({
  initial,
  onClose,
}: {
  initial: QuickReply | null;
  onClose: () => void;
}) {
  const { createQuickReply, updateQuickReply } = useMessageMutations();
  const [title, setTitle] = useState(initial?.title ?? '');
  const [shortcut, setShortcut] = useState(initial?.shortcut ?? '');
  const [category, setCategory] = useState(initial?.category ?? 'General');
  const [body, setBody] = useState(initial?.body ?? '');
  const [problem, setProblem] = useState<Problem | null>(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setProblem(null);
    const payload = {
      title: title.trim(),
      shortcut: shortcut.trim() || null,
      category: category.trim() || 'General',
      body: body.trim(),
    };
    try {
      if (initial) await updateQuickReply.mutateAsync({ id: initial.id, values: payload });
      else await createQuickReply.mutateAsync(payload);
      onClose();
    } catch (error) {
      setProblem(describeError(error));
    }
  };

  return (
    <FormDialog
      open
      title={initial ? 'Edit quick reply' : 'New quick reply'}
      description="Reusable reply snippet for staff in the Inbox."
      submitLabel="Save quick reply"
      saving={createQuickReply.isPending || updateQuickReply.isPending}
      onClose={onClose}
      onSubmit={submit}
    >
      {problem ? <ProblemAlert problem={problem} /> : null}
      <div className="grid gap-3 sm:grid-cols-3">
        <FormField label="Title" required>
          {(props) => <Input {...props} value={title} onChange={(e) => setTitle(e.target.value)} />}
        </FormField>
        <FormField label="Shortcut">
          {(props) => (
            <Input
              {...props}
              placeholder="/location"
              value={shortcut}
              onChange={(e) => setShortcut(e.target.value)}
            />
          )}
        </FormField>
        <FormField label="Category">
          {(props) => (
            <Input {...props} value={category} onChange={(e) => setCategory(e.target.value)} />
          )}
        </FormField>
      </div>
      <FormField label="Message" required>
        {(props) => (
          <Textarea {...props} rows={4} value={body} onChange={(e) => setBody(e.target.value)} />
        )}
      </FormField>
    </FormDialog>
  );
}
