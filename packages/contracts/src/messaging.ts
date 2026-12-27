import { z } from 'zod';
import { PaginationQuerySchema, paginatedSchema } from './pagination.js';

export const MESSAGE_CHANNELS = ['WHATSAPP', 'EMAIL'] as const;
export const MessageChannelSchema = z.enum(MESSAGE_CHANNELS);
export type MessageChannel = z.infer<typeof MessageChannelSchema>;

/** What can be written in a bulk message as {{name}}; each is filled in for the person it goes to. */
export const MESSAGE_PLACEHOLDERS = [
  { code: 'name', label: 'Customer name' },
  { code: 'due', label: 'Amount the customer still owes (0 if nothing)' },
  { code: 'shop', label: 'Company name' },
] as const;
const PLACEHOLDER_CODES: readonly string[] = MESSAGE_PLACEHOLDERS.map((entry) => entry.code);
/** The {{names}} in a message that are not placeholders. */
export function unknownMessagePlaceholders(text: string): string[] {
  const found = [...text.matchAll(/\{\{\s*([^{}]*?)\s*\}\}/g)].map((match) => match[1] ?? '');
  return [...new Set(found.filter((name) => !PLACEHOLDER_CODES.includes(name)))];
}

const MessageTextSchema = z
  .string('Enter the message')
  .trim()
  .min(2, 'Enter the message')
  .max(1000, 'Use at most 1000 characters')
  .superRefine((text, context) => {
    const unknown = unknownMessagePlaceholders(text);
    if (unknown.length > 0)
      context.addIssue({
        code: 'custom',
        message: `Unknown placeholder ${unknown.map((name) => `{{${name}}}`).join(', ')}`,
      });
  });

/** What a message is for. Each purpose has its own WhatsApp template. */
export const MESSAGE_TEMPLATE_KEYS = ['GENERAL', 'INVOICE', 'RECEIPT', 'REMINDER'] as const;
export const MessageTemplateKeySchema = z.enum(MESSAGE_TEMPLATE_KEYS);
export type MessageTemplateKey = z.infer<typeof MessageTemplateKeySchema>;

export const MessagingStatusSchema = z.object({
  whatsapp: z.object({
    configured: z.boolean(),
    /** Whether a template is set up for each purpose, for people who have not written in the last 24 hours. */
    templates: z.object({
      general: z.boolean(),
      invoice: z.boolean(),
      receipt: z.boolean(),
      reminder: z.boolean(),
    }),
  }),
  email: z.object({ configured: z.boolean(), from: z.string().nullable() }),
});
export type MessagingStatus = z.infer<typeof MessagingStatusSchema>;

export const AudienceSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('ALL') }),
  z.object({ kind: z.literal('DUES') }),
  z.object({ kind: z.literal('LEADS') }),
  z.object({
    kind: z.literal('SELECTED'),
    customerIds: z.array(z.uuid()).min(1, 'Choose at least one customer').max(1000),
  }),
]);
export type Audience = z.infer<typeof AudienceSchema>;

export const PreviewBulkRequestSchema = z.object({
  channel: MessageChannelSchema,
  audience: AudienceSchema,
});
export type PreviewBulkRequest = z.input<typeof PreviewBulkRequestSchema>;
export const BulkPreviewSchema = z.object({
  /** People the message would go to. */
  count: z.number().int(),
  /** People in the audience who have no phone number or email address for this channel. */
  withoutContact: z.number().int(),
  /** People in the audience who asked not to get bulk messages and are left out. */
  optedOut: z.number().int(),
  sampleNames: z.array(z.string()),
});
export type BulkPreview = z.infer<typeof BulkPreviewSchema>;

/** Sends one message to many customers. Each person gets their own ordinary message, not a broadcast. */
export const CreateBulkMessageRequestSchema = z
  .object({
    branchId: z.uuid().optional(),
    channel: MessageChannelSchema,
    audience: AudienceSchema,
    subject: z.string().trim().min(1).max(120, 'Use at most 120 characters').optional(),
    body: MessageTextSchema,
    templateName: z.string().trim().min(1).max(100).optional(),
  })
  .refine((value) => value.channel !== 'EMAIL' || value.subject !== undefined, {
    message: 'Enter the subject of the email',
    path: ['subject'],
  });
export type CreateBulkMessageRequest = z.input<typeof CreateBulkMessageRequestSchema>;

/** Sends an invoice or a receipt to the customer as a PDF. */
export const SendDocumentRequestSchema = z.object({
  kind: z.enum(['INVOICE', 'RECEIPT']),
  id: z.uuid(),
  channel: MessageChannelSchema,
  /** A phone number or email address to use instead of the customer's own. */
  to: z.string().trim().min(3).max(200).optional(),
  message: z.string().trim().min(2).max(1000, 'Use at most 1000 characters').optional(),
});
export type SendDocumentRequest = z.input<typeof SendDocumentRequestSchema>;

export const MessageOptOutSchema = z.object({
  customerId: z.string(),
  customerName: z.string(),
  phone: z.string(),
  reason: z.string().nullable(),
  createdAt: z.string(),
});
export type MessageOptOut = z.infer<typeof MessageOptOutSchema>;
export const MessageOptOutListResponseSchema = z.object({ items: z.array(MessageOptOutSchema) });
export type MessageOptOutListResponse = z.infer<typeof MessageOptOutListResponseSchema>;
export const AddOptOutRequestSchema = z.object({
  customerId: z.uuid('Choose a customer'),
  reason: z.string().trim().min(1).max(200, 'Use at most 200 characters').optional(),
});
export type AddOptOutRequest = z.input<typeof AddOptOutRequestSchema>;

export const MessageDeliverySchema = z.object({
  id: z.string(),
  recipientName: z.string(),
  toAddress: z.string(),
  status: z.enum(['PENDING', 'SENT', 'DELIVERED', 'READ', 'FAILED']),
  /** How it went: as a free message, as a document, as a template (outside the 24-hour window) or as an email. */
  via: z.enum(['TEXT', 'DOCUMENT', 'TEMPLATE', 'EMAIL']).nullable(),
  error: z.string().nullable(),
  attempts: z.number().int(),
  sentAt: z.string().nullable(),
  deliveredAt: z.string().nullable().optional(),
  readAt: z.string().nullable().optional(),
});
export type MessageDelivery = z.infer<typeof MessageDeliverySchema>;

export const MessageCampaignSchema = z.object({
  id: z.string(),
  kind: z.enum(['BULK', 'INVOICE', 'RECEIPT']),
  channel: MessageChannelSchema,
  subject: z.string().nullable(),
  body: z.string(),
  audience: z.string(),
  templateKey: MessageTemplateKeySchema,
  templateName: z.string().nullable().optional(),
  createdAt: z.string(),
  createdByName: z.string().nullable(),
  total: z.number().int(),
  sent: z.number().int(),
  failed: z.number().int(),
  pending: z.number().int(),
  /** Every delivery, for one campaign opened on its own. */
  deliveries: z.array(MessageDeliverySchema).optional(),
});
export type MessageCampaign = z.infer<typeof MessageCampaignSchema>;

export const MessageCampaignListQuerySchema = PaginationQuerySchema.extend({
  kind: z.enum(['BULK', 'INVOICE', 'RECEIPT']).optional(),
  channel: MessageChannelSchema.optional(),
  q: z.string().trim().max(100).optional(),
});
export type MessageCampaignListQuery = z.input<typeof MessageCampaignListQuerySchema>;
export const MessageCampaignListResponseSchema = paginatedSchema(MessageCampaignSchema);
export type MessageCampaignListResponse = z.infer<typeof MessageCampaignListResponseSchema>;

// ---------- 2-Way Inbox ----------

export const THREAD_STATUSES = ['OPEN', 'PENDING', 'CLOSED'] as const;
export const ThreadStatusSchema = z.enum(THREAD_STATUSES);
export type ThreadStatus = z.infer<typeof ThreadStatusSchema>;

export const ThreadMessageSchema = z.object({
  id: z.string(),
  threadId: z.string(),
  direction: z.enum(['INBOUND', 'OUTBOUND']),
  channel: MessageChannelSchema,
  kind: z.enum(['TEXT', 'TEMPLATE', 'DOCUMENT', 'IMAGE', 'AUDIO', 'VIDEO']),
  body: z.string(),
  templateName: z.string().nullable(),
  mediaUrl: z.string().nullable(),
  fileName: z.string().nullable(),
  status: z.enum(['PENDING', 'SENT', 'DELIVERED', 'READ', 'FAILED']),
  error: z.string().nullable(),
  sentAt: z.string(),
  deliveredAt: z.string().nullable(),
  readAt: z.string().nullable(),
});
export type ThreadMessage = z.infer<typeof ThreadMessageSchema>;

export const MessageThreadSchema = z.object({
  id: z.string(),
  branchId: z.string(),
  customerId: z.string().nullable(),
  phone: z.string(),
  contactName: z.string(),
  status: ThreadStatusSchema,
  unreadCount: z.number().int(),
  assignedUserId: z.string().nullable(),
  lastInboundAt: z.string().nullable(),
  lastMessageAt: z.string(),
  lastMessagePreview: z.string().nullable(),
  windowOpen: z.boolean(),
  customerDue: z.number().nullable().optional(),
  optedOut: z.boolean().optional(),
  messages: z.array(ThreadMessageSchema).optional(),
});
export type MessageThread = z.infer<typeof MessageThreadSchema>;

export const ThreadListQuerySchema = PaginationQuerySchema.extend({
  status: ThreadStatusSchema.optional(),
  unreadOnly: z.coerce.boolean().optional(),
  q: z.string().trim().max(100).optional(),
});
export type ThreadListQuery = z.input<typeof ThreadListQuerySchema>;
export const ThreadListResponseSchema = paginatedSchema(MessageThreadSchema);
export type ThreadListResponse = z.infer<typeof ThreadListResponseSchema>;

export const StartThreadRequestSchema = z.object({
  customerId: z.uuid().optional(),
  phone: z.string().trim().min(7).max(20).optional(),
  contactName: z.string().trim().min(1).max(120).optional(),
});
export type StartThreadRequest = z.input<typeof StartThreadRequestSchema>;

export const SendThreadMessageRequestSchema = z.object({
  kind: z.enum(['TEXT', 'TEMPLATE']).default('TEXT'),
  body: z.string().trim().min(1, 'Enter a message').max(2000, 'Use at most 2000 characters'),
  templateName: z.string().trim().min(1).max(120).optional(),
});
export type SendThreadMessageRequest = z.input<typeof SendThreadMessageRequestSchema>;

export const UpdateThreadRequestSchema = z.object({
  status: ThreadStatusSchema.optional(),
  markRead: z.boolean().optional(),
});
export type UpdateThreadRequest = z.input<typeof UpdateThreadRequestSchema>;

// ---------- Templates ----------

export const TEMPLATE_CATEGORIES = ['UTILITY', 'MARKETING', 'AUTHENTICATION'] as const;
export const TemplateCategorySchema = z.enum(TEMPLATE_CATEGORIES);
export const TEMPLATE_HEADER_TYPES = ['NONE', 'TEXT', 'IMAGE', 'VIDEO', 'DOCUMENT'] as const;
export const TemplateHeaderTypeSchema = z.enum(TEMPLATE_HEADER_TYPES);
export type TemplateHeaderType = z.infer<typeof TemplateHeaderTypeSchema>;
export const TEMPLATE_STATUSES = ['DRAFT', 'APPROVED', 'PENDING', 'REJECTED'] as const;
export const TemplateStatusSchema = z.enum(TEMPLATE_STATUSES);

export const MessageTemplateSchema = z.object({
  id: z.string(),
  name: z.string(),
  purpose: MessageTemplateKeySchema,
  category: TemplateCategorySchema,
  language: z.string(),
  headerType: TemplateHeaderTypeSchema.default('NONE'),
  headerText: z.string().nullable(),
  headerMediaUrl: z.string().nullable().optional(),
  headerFileName: z.string().nullable().optional(),
  body: z.string(),
  footerText: z.string().nullable(),
  status: TemplateStatusSchema,
  isDefault: z.boolean(),
  metaTemplateId: z.string().nullable().optional(),
  rejectionReason: z.string().nullable().optional(),
  updatedAt: z.string(),
});
export type MessageTemplate = z.infer<typeof MessageTemplateSchema>;
export const MessageTemplateListResponseSchema = z.object({
  items: z.array(MessageTemplateSchema),
});
export type MessageTemplateListResponse = z.infer<typeof MessageTemplateListResponseSchema>;

export const UpsertMessageTemplateRequestSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Enter a template name')
    .max(100)
    .regex(/^[a-z0-9_]+$/, 'Use lowercase letters, numbers, and underscores only'),
  purpose: MessageTemplateKeySchema.default('GENERAL'),
  category: TemplateCategorySchema.default('UTILITY'),
  language: z.string().trim().min(2).max(15).default('en'),
  headerType: TemplateHeaderTypeSchema.default('NONE'),
  headerText: z.string().trim().max(120).nullable().optional(),
  headerMediaUrl: z.string().trim().max(1000).nullable().optional(),
  headerFileName: z.string().trim().max(200).nullable().optional(),
  body: z.string().trim().min(2, 'Enter template body').max(1024),
  footerText: z.string().trim().max(120).nullable().optional(),
  status: TemplateStatusSchema.optional(),
  isDefault: z.boolean().default(false),
});
export type UpsertMessageTemplateRequest = z.input<typeof UpsertMessageTemplateRequestSchema>;

// ---------- Quick Replies ----------

export const QuickReplySchema = z.object({
  id: z.string(),
  title: z.string(),
  shortcut: z.string().nullable(),
  body: z.string(),
  category: z.string(),
  updatedAt: z.string(),
});
export type QuickReply = z.infer<typeof QuickReplySchema>;
export const QuickReplyListResponseSchema = z.object({ items: z.array(QuickReplySchema) });
export type QuickReplyListResponse = z.infer<typeof QuickReplyListResponseSchema>;

export const UpsertQuickReplyRequestSchema = z.object({
  title: z.string().trim().min(1, 'Enter a title').max(80),
  shortcut: z.string().trim().max(30).nullable().optional(),
  body: z.string().trim().min(1, 'Enter reply text').max(1000),
  category: z.string().trim().min(1).max(40).default('General'),
});
export type UpsertQuickReplyRequest = z.input<typeof UpsertQuickReplyRequestSchema>;

// ---------- WhatsApp / Messaging Settings ----------

export const MessagingSettingsSchema = z.object({
  whatsappEnabled: z.boolean(),
  phoneNumberId: z.string().nullable(),
  wabaId: z.string().nullable(),
  hasAccessToken: z.boolean(),
  accessTokenMasked: z.string().nullable(),
  hasAppSecret: z.boolean(),
  verifyToken: z.string().nullable(),
  countryCode: z.string(),
  templateLanguage: z.string(),
  defaultTemplateName: z.string().nullable(),
  invoiceTemplateName: z.string().nullable(),
  receiptTemplateName: z.string().nullable(),
  reminderTemplateName: z.string().nullable(),
  autoSendInvoicePdf: z.boolean().default(true),
  autoSendReceiptPdf: z.boolean().default(true),
  autoSendDueReminder: z.boolean().default(false),
  envConfigured: z.boolean(),
  emailConfigured: z.boolean(),
  emailFrom: z.string().nullable(),
});
export type MessagingSettings = z.infer<typeof MessagingSettingsSchema>;

export const UpdateMessagingSettingsRequestSchema = z.object({
  whatsappEnabled: z.boolean().optional(),
  phoneNumberId: z.string().trim().max(80).nullable().optional(),
  wabaId: z.string().trim().max(80).nullable().optional(),
  accessToken: z.string().trim().max(500).nullable().optional(),
  appSecret: z.string().trim().max(200).nullable().optional(),
  verifyToken: z.string().trim().max(120).nullable().optional(),
  countryCode: z.string().trim().min(1).max(6).optional(),
  templateLanguage: z.string().trim().min(2).max(15).optional(),
  defaultTemplateName: z.string().trim().max(100).nullable().optional(),
  invoiceTemplateName: z.string().trim().max(100).nullable().optional(),
  receiptTemplateName: z.string().trim().max(100).nullable().optional(),
  reminderTemplateName: z.string().trim().max(100).nullable().optional(),
  autoSendInvoicePdf: z.boolean().optional(),
  autoSendReceiptPdf: z.boolean().optional(),
  autoSendDueReminder: z.boolean().optional(),
});
export type UpdateMessagingSettingsRequest = z.input<typeof UpdateMessagingSettingsRequestSchema>;
