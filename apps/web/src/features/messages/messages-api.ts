import {
  BulkPreviewSchema,
  MessageCampaignListResponseSchema,
  MessageCampaignSchema,
  MessageOptOutListResponseSchema,
  MessageOptOutSchema,
  MessageTemplateListResponseSchema,
  MessageTemplateSchema,
  MessageThreadSchema,
  MessagingSettingsSchema,
  MessagingStatusSchema,
  QuickReplyListResponseSchema,
  QuickReplySchema,
  ThreadListResponseSchema,
  ThreadMessageSchema,
} from '@erp/contracts';
import type {
  AddOptOutRequest,
  BulkPreview,
  CreateBulkMessageRequest,
  MessageCampaign,
  MessageCampaignListResponse,
  MessageChannel,
  MessageOptOut,
  MessageOptOutListResponse,
  MessageTemplate,
  MessageTemplateListResponse,
  MessageThread,
  MessagingSettings,
  MessagingStatus,
  PreviewBulkRequest,
  QuickReply,
  QuickReplyListResponse,
  SendDocumentRequest,
  SendThreadMessageRequest,
  StartThreadRequest,
  ThreadListResponse,
  ThreadMessage,
  ThreadStatus,
  UpdateMessagingSettingsRequest,
  UpdateThreadRequest,
  UpsertMessageTemplateRequest,
  UpsertQuickReplyRequest,
} from '@erp/contracts';
import { z } from 'zod';
import { api } from '@/lib/api';

export function getMessagingStatus(): Promise<MessagingStatus> {
  return api.get('/messages/status', MessagingStatusSchema);
}
export function previewBulk(values: PreviewBulkRequest): Promise<BulkPreview> {
  return api.post('/messages/bulk/preview', values, BulkPreviewSchema);
}
export function createBulk(values: CreateBulkMessageRequest): Promise<MessageCampaign> {
  return api.post('/messages/bulk', values, MessageCampaignSchema);
}
/** Sends the next few waiting messages of a campaign. */
export function sendCampaign(id: string): Promise<MessageCampaign> {
  return api.post(`/messages/campaigns/${id}/send`, {}, MessageCampaignSchema);
}
export function retryCampaign(id: string): Promise<MessageCampaign> {
  return api.post(`/messages/campaigns/${id}/retry`, {}, MessageCampaignSchema);
}
export function getCampaign(id: string): Promise<MessageCampaign> {
  return api.get(`/messages/campaigns/${id}`, MessageCampaignSchema);
}
export function listCampaigns(params: {
  page: number;
  pageSize: number;
  kind?: 'BULK' | 'INVOICE' | 'RECEIPT';
  channel?: MessageChannel;
  q?: string;
}): Promise<MessageCampaignListResponse> {
  const qs = new URLSearchParams({
    page: String(params.page),
    pageSize: String(params.pageSize),
  });
  if (params.kind) qs.set('kind', params.kind);
  if (params.channel) qs.set('channel', params.channel);
  if (params.q) qs.set('q', params.q);
  return api.get(`/messages/campaigns?${qs.toString()}`, MessageCampaignListResponseSchema);
}
/** Sends an invoice or a receipt to the customer as a PDF. */
export function sendDocument(values: SendDocumentRequest): Promise<MessageCampaign> {
  return api.post('/messages/documents', values, MessageCampaignSchema);
}
export function listOptOuts(): Promise<MessageOptOutListResponse> {
  return api.get('/messages/opt-outs', MessageOptOutListResponseSchema);
}
export function addOptOut(values: AddOptOutRequest): Promise<MessageOptOut> {
  return api.post('/messages/opt-outs', values, MessageOptOutSchema);
}
export function removeOptOut(customerId: string): Promise<MessageOptOutListResponse> {
  return api.delete(`/messages/opt-outs/${customerId}`, MessageOptOutListResponseSchema);
}

// ---------- 2-Way Inbox ----------

export function listThreads(params: {
  page: number;
  pageSize: number;
  status?: ThreadStatus;
  unreadOnly?: boolean;
  q?: string;
}): Promise<ThreadListResponse> {
  const qs = new URLSearchParams({
    page: String(params.page),
    pageSize: String(params.pageSize),
  });
  if (params.status) qs.set('status', params.status);
  if (params.unreadOnly) qs.set('unreadOnly', 'true');
  if (params.q) qs.set('q', params.q);
  return api.get(`/messages/threads?${qs.toString()}`, ThreadListResponseSchema);
}
export function startThread(values: StartThreadRequest): Promise<MessageThread> {
  return api.post('/messages/threads', values, MessageThreadSchema);
}
export function getThread(id: string): Promise<MessageThread> {
  return api.get(`/messages/threads/${id}`, MessageThreadSchema);
}
export function updateThread(id: string, values: UpdateThreadRequest): Promise<MessageThread> {
  return api.patch(`/messages/threads/${id}`, values, MessageThreadSchema);
}
export function sendThreadMessage(
  id: string,
  values: SendThreadMessageRequest,
): Promise<ThreadMessage> {
  return api.post(`/messages/threads/${id}/messages`, values, ThreadMessageSchema);
}
export function sendThreadMedia(
  id: string,
  file: File,
  caption?: string,
): Promise<ThreadMessage> {
  const qs = new URLSearchParams({ fileName: file.name });
  if (caption?.trim()) qs.set('caption', caption.trim());
  return api.upload(`/messages/threads/${id}/media?${qs.toString()}`, file, {}, ThreadMessageSchema);
}
const UploadMediaSchema = z.object({
  mediaUrl: z.string(),
  fileName: z.string(),
  mimeType: z.string(),
});
export function uploadTemplateMedia(
  file: File,
): Promise<{ mediaUrl: string; fileName: string; mimeType: string }> {
  const qs = new URLSearchParams({ fileName: file.name });
  return api.upload(`/messages/media/upload?${qs.toString()}`, file, {}, UploadMediaSchema);
}

// ---------- Templates ----------

export function listTemplates(): Promise<MessageTemplateListResponse> {
  return api.get('/messages/templates', MessageTemplateListResponseSchema);
}
export function createTemplate(values: UpsertMessageTemplateRequest): Promise<MessageTemplate> {
  return api.post('/messages/templates', values, MessageTemplateSchema);
}
export function loadPresetTemplates(): Promise<MessageTemplateListResponse> {
  return api.post('/messages/templates/presets', {}, MessageTemplateListResponseSchema);
}
export function syncTemplatesFromMeta(): Promise<MessageTemplateListResponse> {
  return api.post('/messages/templates/sync', {}, MessageTemplateListResponseSchema);
}
export function submitTemplateToMeta(id: string): Promise<MessageTemplate> {
  return api.post(`/messages/templates/${id}/submit`, {}, MessageTemplateSchema);
}
export function sendDueReminders(branchId?: string): Promise<MessageCampaign> {
  return api.post(
    '/messages/dues/send-reminders',
    branchId ? { branchId } : {},
    MessageCampaignSchema,
  );
}
export function updateTemplate(
  id: string,
  values: UpsertMessageTemplateRequest,
): Promise<MessageTemplate> {
  return api.patch(`/messages/templates/${id}`, values, MessageTemplateSchema);
}
export function deleteTemplate(id: string): Promise<void> {
  return api.delete(`/messages/templates/${id}`, z.undefined());
}

// ---------- Quick Replies ----------

export function listQuickReplies(): Promise<QuickReplyListResponse> {
  return api.get('/messages/quick-replies', QuickReplyListResponseSchema);
}
export function createQuickReply(values: UpsertQuickReplyRequest): Promise<QuickReply> {
  return api.post('/messages/quick-replies', values, QuickReplySchema);
}
export function loadPresetQuickReplies(): Promise<QuickReplyListResponse> {
  return api.post('/messages/quick-replies/presets', {}, QuickReplyListResponseSchema);
}
export function updateQuickReply(
  id: string,
  values: UpsertQuickReplyRequest,
): Promise<QuickReply> {
  return api.patch(`/messages/quick-replies/${id}`, values, QuickReplySchema);
}
export function deleteQuickReply(id: string): Promise<void> {
  return api.delete(`/messages/quick-replies/${id}`, z.undefined());
}

// ---------- Settings ----------

export function getMessagingSettings(): Promise<MessagingSettings> {
  return api.get('/messages/settings', MessagingSettingsSchema);
}
export function updateMessagingSettings(
  values: UpdateMessagingSettingsRequest,
): Promise<MessagingSettings> {
  return api.patch('/messages/settings', values, MessagingSettingsSchema);
}
const TestConnectionSchema = z.object({ ok: z.boolean(), message: z.string() });
export function testWhatsAppConnection(): Promise<{ ok: boolean; message: string }> {
  return api.post('/messages/settings/test', {}, TestConnectionSchema);
}
