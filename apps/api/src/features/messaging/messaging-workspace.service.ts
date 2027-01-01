import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable, Optional, forwardRef } from '@nestjs/common';
import {
  MessageTemplateListResponseSchema,
  QuickReplyListResponseSchema,
  SendThreadMessageRequestSchema,
  StartThreadRequestSchema,
  ThreadListQuerySchema,
  UpdateMessagingSettingsRequestSchema,
  UpdateThreadRequestSchema,
  UpsertMessageTemplateRequestSchema,
  UpsertQuickReplyRequestSchema,
} from '@erp/contracts';
import type {
  MessageChannel,
  MessageTemplate,
  MessageTemplateKey,
  MessageTemplateListResponse,
  MessageThread,
  MessagingSettings,
  QuickReply,
  QuickReplyListResponse,
  ThreadListResponse,
  ThreadMessage,
} from '@erp/contracts';
import { Prisma } from '@prisma/client';
import { AuditService } from '../../common/audit/audit.service.js';
import { BranchContextService } from '../../common/branch-context/branch-context.service.js';
import { APP_CONFIG } from '../../common/config/config.module.js';
import type { Env } from '../../common/config/env.js';
import {
  BusinessRuleError,
  ForbiddenError,
  NotFoundError,
  ValidationFailedError,
} from '../../common/errors/domain-errors.js';
import { buildPage, toSkipTake } from '../../common/pagination/pagination.js';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import type { TxClient } from '../../common/prisma/scoped-prisma.service.js';
import { TransactionService } from '../../common/prisma/transaction.service.js';
import { STORAGE_SERVICE } from '../../common/storage/storage.service.js';
import type { StorageService } from '../../common/storage/storage.service.js';
import type { AuthContext } from '../auth/auth.types.js';
import { balancesSql } from '../payments/balances.js';
import { AUTO_MESSAGING_HOOK } from './auto-messaging.token.js';
import type { AutoMessagingHook } from './auto-messaging.token.js';
import {
  CloudWhatsAppClient,
  WHATSAPP_CLIENT,
  toWhatsAppNumber,
} from './clients.js';
import type { WhatsAppClient, WhatsAppTemplates } from './clients.js';

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

function isWindowOpen(lastInboundAt: Date | null): boolean {
  if (!lastInboundAt) return false;
  return Date.now() - lastInboundAt.getTime() < TWENTY_FOUR_HOURS_MS;
}

function maskSecret(value: string | null): string | null {
  if (!value) return null;
  if (value.length <= 8) return '••••••••';
  return `${value.slice(0, 4)}••••${value.slice(-4)}`;
}

function threadMessageDto(row: Prisma.ThreadMessageGetPayload<object>): ThreadMessage {
  return {
    id: row.id,
    threadId: row.threadId,
    direction: row.direction as ThreadMessage['direction'],
    channel: row.channel as MessageChannel,
    kind: row.kind as ThreadMessage['kind'],
    body: row.body,
    templateName: row.templateName,
    mediaUrl: row.mediaUrl,
    fileName: row.fileName,
    status: row.status as ThreadMessage['status'],
    error: row.error,
    sentAt: row.sentAt.toISOString(),
    deliveredAt: row.deliveredAt?.toISOString() ?? null,
    readAt: row.readAt?.toISOString() ?? null,
  };
}

function threadDto(
  row: Prisma.MessageThreadGetPayload<object>,
  extras?: { customerDue?: number | null; optedOut?: boolean; messages?: ThreadMessage[] },
): MessageThread {
  return {
    id: row.id,
    branchId: row.branchId,
    customerId: row.customerId,
    phone: row.phone,
    contactName: row.contactName,
    status: row.status as MessageThread['status'],
    unreadCount: row.unreadCount,
    assignedUserId: row.assignedUserId,
    lastInboundAt: row.lastInboundAt?.toISOString() ?? null,
    lastMessageAt: row.lastMessageAt.toISOString(),
    lastMessagePreview: row.lastMessagePreview,
    windowOpen: isWindowOpen(row.lastInboundAt),
    ...(extras?.customerDue !== undefined ? { customerDue: extras.customerDue } : {}),
    ...(extras?.optedOut !== undefined ? { optedOut: extras.optedOut } : {}),
    ...(extras?.messages !== undefined ? { messages: extras.messages } : {}),
  };
}

function templateDto(row: Prisma.MessageTemplateGetPayload<object>): MessageTemplate {
  return {
    id: row.id,
    name: row.name,
    purpose: row.purpose as MessageTemplateKey,
    category: row.category as MessageTemplate['category'],
    language: row.language,
    headerType: (row.headerType ?? 'NONE') as MessageTemplate['headerType'],
    headerText: row.headerText,
    headerMediaUrl: row.headerMediaUrl ?? null,
    headerFileName: row.headerFileName ?? null,
    body: row.body,
    footerText: row.footerText,
    status: row.status as MessageTemplate['status'],
    isDefault: row.isDefault,
    metaTemplateId: row.metaTemplateId,
    rejectionReason: row.rejectionReason,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function quickReplyDto(row: Prisma.QuickReplyGetPayload<object>): QuickReply {
  return {
    id: row.id,
    title: row.title,
    shortcut: row.shortcut,
    body: row.body,
    category: row.category,
    updatedAt: row.updatedAt.toISOString(),
  };
}

const DEFAULT_DEALERSHIP_TEMPLATES = [
  {
    name: 'moyna_general_update',
    purpose: 'GENERAL',
    category: 'UTILITY',
    language: 'en',
    headerText: 'Moyna Enterprise',
    body: 'Hello, here is an update from Moyna Enterprise: {{1}} Thank you.',
    footerText: 'E-Rickshaw · Batteries · Spare Parts',
    status: 'DRAFT',
    isDefault: true,
  },
  {
    name: 'moyna_payment_reminder',
    purpose: 'REMINDER',
    category: 'UTILITY',
    language: 'en',
    headerText: 'Payment Reminder',
    body: 'Dear customer, {{1}} Please ignore if already paid.',
    footerText: 'Moyna Enterprise',
    status: 'DRAFT',
    isDefault: true,
  },
  {
    name: 'moyna_invoice_share',
    purpose: 'INVOICE',
    category: 'UTILITY',
    language: 'en',
    headerText: 'Invoice Issued',
    body: 'Dear customer, {{1}} Thank you for your business.',
    footerText: 'Moyna Enterprise',
    status: 'DRAFT',
    isDefault: true,
  },
  {
    name: 'moyna_receipt_share',
    purpose: 'RECEIPT',
    category: 'UTILITY',
    language: 'en',
    headerText: 'Payment Receipt',
    body: 'Dear customer, {{1}} Thank you for your payment.',
    footerText: 'Moyna Enterprise',
    status: 'DRAFT',
    isDefault: true,
  },
  {
    name: 'moyna_lead_followup',
    purpose: 'GENERAL',
    category: 'UTILITY',
    language: 'en',
    headerText: 'Moyna Enterprise Showroom',
    body: 'Hello, {{1}} Visit Moyna Enterprise for a test ride and best e-rickshaw offers.',
    footerText: 'E-Rickshaw · Batteries · Spare Parts',
    status: 'DRAFT',
    isDefault: false,
  },
] as const;

const DEFAULT_QUICK_REPLIES = [
  {
    title: 'Showroom Address & Timings',
    shortcut: '/location',
    category: 'General',
    body: 'Our showroom is open Monday to Saturday from 9:30 AM to 7:30 PM. Reply here if you would like to schedule a visit or test ride!',
  },
  {
    title: 'Document Checklist (E-Rickshaw)',
    shortcut: '/docs',
    category: 'Sales',
    body: 'For booking & registration, please keep ready: 1) Aadhaar Card, 2) Voter ID / PAN, 3) 2 Passport Photos, and 4) Bank Passbook (for finance).',
  },
  {
    title: 'Battery Warranty Support',
    shortcut: '/warranty',
    category: 'Service',
    body: 'Please share your battery serial number and purchase invoice date so our service team can check warranty eligibility right away.',
  },
  {
    title: 'Payment Confirmation',
    shortcut: '/paid',
    category: 'Billing',
    body: 'Thank you for your payment! We are updating your ledger and will send your official receipt shortly.',
  },
] as const;

@Injectable()
export class MessagingWorkspaceService {
  constructor(
    @Inject(TransactionService) private readonly transactions: TransactionService,
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(BranchContextService) private readonly contexts: BranchContextService,
    @Inject(WHATSAPP_CLIENT) private readonly envWhatsApp: WhatsAppClient,
    @Inject(APP_CONFIG) private readonly env: Env,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
    @Optional()
    @Inject(forwardRef(() => AUTO_MESSAGING_HOOK))
    private readonly autoMessaging?: AutoMessagingHook,
  ) {}

  private async resolveBranchId(tx: TxClient, requested?: string): Promise<string> {
    if (requested) return requested;
    const context = this.contexts.require();
    if (context.branchIds[0]) return context.branchIds[0];
    const first = await tx.branch.findFirst({ orderBy: { createdAt: 'asc' }, select: { id: true } });
    if (first) return first.id;
    throw new ValidationFailedError('Choose the branch', [
      { field: 'branchId', message: 'No branch found' },
    ]);
  }

  private async findSettingsForBranch(
    tx: Pick<TxClient, 'messagingSettings'>,
    branchId: string,
  ) {
    const direct = await tx.messagingSettings.findUnique({ where: { branchId } });
    if (direct) return direct;
    // Fall back to the primary/company WhatsApp settings when a branch uses the shared WhatsApp number.
    return this.prisma.$transaction(async (adminTx) => {
      await adminTx.$queryRaw`SELECT set_config('app.is_super', 'true', true)`;
      return adminTx.messagingSettings.findFirst({
        where: { whatsappEnabled: true },
        orderBy: { createdAt: 'asc' },
      });
    });
  }

  /**
   * Resolves the active WhatsApp client for a branch: uses per-branch DB settings when enabled and configured,
   * falls back to the shared company WhatsApp settings, and finally to the environment-configured WHATSAPP_CLIENT.
   */
  async resolveWhatsAppClient(
    tx: Pick<TxClient, 'messagingSettings'>,
    branchId: string,
  ): Promise<{ client: WhatsAppClient; countryCode: string }> {
    const settings = await this.findSettingsForBranch(tx, branchId);
    if (settings && settings.whatsappEnabled && settings.phoneNumberId && settings.accessToken) {
      const templates: WhatsAppTemplates = {
        general: settings.defaultTemplateName ?? (this.env.WHATSAPP_TEMPLATE_NAME || null),
        invoice: settings.invoiceTemplateName ?? (this.env.WHATSAPP_TEMPLATE_INVOICE || null),
        receipt: settings.receiptTemplateName ?? (this.env.WHATSAPP_TEMPLATE_RECEIPT || null),
        reminder: settings.reminderTemplateName ?? (this.env.WHATSAPP_TEMPLATE_REMINDER || null),
      };
      return {
        client: new CloudWhatsAppClient(
          settings.accessToken,
          settings.phoneNumberId,
          this.env.WHATSAPP_API_VERSION,
          templates,
          settings.templateLanguage || this.env.WHATSAPP_TEMPLATE_LANGUAGE,
        ),
        countryCode: settings.countryCode || this.env.WHATSAPP_COUNTRY_CODE,
      };
    }
    return {
      client: this.envWhatsApp,
      countryCode: this.env.WHATSAPP_COUNTRY_CODE,
    };
  }

  // ---------- Settings ----------

  async getSettings(branchId?: string): Promise<MessagingSettings> {
    return this.transactions.run(async (tx) => {
      const resolvedBranch = await this.resolveBranchId(tx, branchId);
      const row = await this.findSettingsForBranch(tx, resolvedBranch);
      return {
        whatsappEnabled: row?.whatsappEnabled ?? this.envWhatsApp.configured,
        phoneNumberId: row?.phoneNumberId ?? (this.env.WHATSAPP_PHONE_NUMBER_ID || null),
        wabaId: row?.wabaId ?? null,
        hasAccessToken: Boolean(row?.accessToken || this.env.WHATSAPP_TOKEN),
        accessTokenMasked: maskSecret(row?.accessToken ?? (this.env.WHATSAPP_TOKEN || null)),
        hasAppSecret: Boolean(row?.appSecret),
        verifyToken: row?.verifyToken ?? null,
        countryCode: row?.countryCode ?? this.env.WHATSAPP_COUNTRY_CODE,
        templateLanguage: row?.templateLanguage ?? this.env.WHATSAPP_TEMPLATE_LANGUAGE,
        defaultTemplateName: row?.defaultTemplateName ?? (this.env.WHATSAPP_TEMPLATE_NAME || null),
        invoiceTemplateName: row?.invoiceTemplateName ?? (this.env.WHATSAPP_TEMPLATE_INVOICE || null),
        receiptTemplateName: row?.receiptTemplateName ?? (this.env.WHATSAPP_TEMPLATE_RECEIPT || null),
        reminderTemplateName: row?.reminderTemplateName ?? (this.env.WHATSAPP_TEMPLATE_REMINDER || null),
        autoSendInvoicePdf: row?.autoSendInvoicePdf ?? true,
        autoSendReceiptPdf: row?.autoSendReceiptPdf ?? true,
        autoSendDueReminder: row?.autoSendDueReminder ?? false,
        envConfigured: this.envWhatsApp.configured,
        emailConfigured: Boolean(
          this.env.SMTP_HOST && this.env.SMTP_USER && this.env.SMTP_PASSWORD && this.env.SMTP_FROM,
        ),
        emailFrom: this.env.SMTP_FROM || null,
      };
    });
  }

  async updateSettings(auth: AuthContext, body: unknown, branchId?: string): Promise<MessagingSettings> {
    const input = UpdateMessagingSettingsRequestSchema.parse(body);
    await this.transactions.run(async (tx) => {
      const resolvedBranch = await this.resolveBranchId(tx, branchId);
      const existing = await tx.messagingSettings.findUnique({ where: { branchId: resolvedBranch } });
      const fallback = existing ? null : await this.findSettingsForBranch(tx, resolvedBranch);
      const data: Prisma.MessagingSettingsUncheckedCreateInput = {
        branchId: resolvedBranch,
        whatsappEnabled:
          input.whatsappEnabled ?? existing?.whatsappEnabled ?? fallback?.whatsappEnabled ?? false,
        phoneNumberId:
          input.phoneNumberId !== undefined
            ? input.phoneNumberId
            : (existing?.phoneNumberId ?? fallback?.phoneNumberId ?? null),
        wabaId:
          input.wabaId !== undefined ? input.wabaId : (existing?.wabaId ?? fallback?.wabaId ?? null),
        accessToken:
          input.accessToken && !input.accessToken.includes('••••')
            ? input.accessToken
            : input.accessToken === null
              ? null
              : (existing?.accessToken ?? fallback?.accessToken ?? null),
        appSecret:
          input.appSecret !== undefined
            ? input.appSecret
            : (existing?.appSecret ?? fallback?.appSecret ?? null),
        verifyToken:
          input.verifyToken !== undefined
            ? input.verifyToken
            : (existing?.verifyToken ?? fallback?.verifyToken ?? null),
        countryCode: input.countryCode ?? existing?.countryCode ?? '91',
        templateLanguage: input.templateLanguage ?? existing?.templateLanguage ?? 'en',
        defaultTemplateName:
          input.defaultTemplateName !== undefined
            ? input.defaultTemplateName
            : (existing?.defaultTemplateName ?? null),
        invoiceTemplateName:
          input.invoiceTemplateName !== undefined
            ? input.invoiceTemplateName
            : (existing?.invoiceTemplateName ?? null),
        receiptTemplateName:
          input.receiptTemplateName !== undefined
            ? input.receiptTemplateName
            : (existing?.receiptTemplateName ?? null),
        reminderTemplateName:
          input.reminderTemplateName !== undefined
            ? input.reminderTemplateName
            : (existing?.reminderTemplateName ?? null),
        autoSendInvoicePdf:
          input.autoSendInvoicePdf ?? existing?.autoSendInvoicePdf ?? true,
        autoSendReceiptPdf:
          input.autoSendReceiptPdf ?? existing?.autoSendReceiptPdf ?? true,
        autoSendDueReminder:
          input.autoSendDueReminder ?? existing?.autoSendDueReminder ?? false,
        createdBy: existing?.createdBy ?? auth.userId,
        updatedBy: auth.userId,
      };
      if (existing) {
        await tx.messagingSettings.update({
          where: { branchId: resolvedBranch },
          data,
        });
      } else {
        await tx.messagingSettings.create({ data });
      }
      await this.audit.record(tx, {
        action: 'MESSAGING_SETTINGS_UPDATED',
        entityType: 'MessagingSettings',
        entityId: resolvedBranch,
        branchId: resolvedBranch,
        newValue: {
          whatsappEnabled: data.whatsappEnabled,
          phoneNumberId: data.phoneNumberId,
          countryCode: data.countryCode,
        },
      });
    });
    return this.getSettings(branchId);
  }

  async testWhatsAppConnection(branchId?: string): Promise<{ ok: boolean; message: string }> {
    const config = await this.transactions.run(async (tx) => {
      const resolvedBranch = await this.resolveBranchId(tx, branchId);
      const row = await this.findSettingsForBranch(tx, resolvedBranch);
      const phoneNumberId = row?.phoneNumberId ?? (this.env.WHATSAPP_PHONE_NUMBER_ID || null);
      const token = row?.accessToken ?? (this.env.WHATSAPP_TOKEN || null);
      return { phoneNumberId, token };
    });
    if (!config.phoneNumberId || !config.token) {
      return {
        ok: false,
        message: 'WhatsApp is not connected yet. Enter your Phone Number ID and Access Token to test.',
      };
    }
    try {
      const url = `https://graph.facebook.com/${this.env.WHATSAPP_API_VERSION}/${config.phoneNumberId}?fields=display_phone_number,verified_name`;
      const response = await fetch(url, {
        headers: { Authorization: `Bearer ${config.token}` },
      });
      const json = (await response.json().catch(() => null)) as
        | { display_phone_number?: string; verified_name?: string; error?: { message?: string } }
        | null;
      if (!response.ok) {
        return {
          ok: false,
          message: json?.error?.message ?? `Meta Graph API returned HTTP ${response.status}`,
        };
      }
      return {
        ok: true,
        message: `Connected to ${json?.verified_name ?? 'WhatsApp Business'} (${json?.display_phone_number ?? config.phoneNumberId})`,
      };
    } catch (error) {
      return {
        ok: false,
        message: `Could not reach Meta Graph API: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
  }

  // ---------- Templates ----------

  async listTemplates(branchId?: string): Promise<MessageTemplateListResponse> {
    return this.transactions.run(async (tx) => {
      const resolvedBranch = await this.resolveBranchId(tx, branchId);
      const rows = await tx.messageTemplate.findMany({
        where: { branchId: resolvedBranch },
        orderBy: [{ purpose: 'asc' }, { name: 'asc' }],
      });
      return MessageTemplateListResponseSchema.parse({ items: rows.map(templateDto) });
    });
  }

  async createTemplate(auth: AuthContext, body: unknown, branchId?: string): Promise<MessageTemplate> {
    const input = UpsertMessageTemplateRequestSchema.parse(body);
    return this.transactions.run(async (tx) => {
      const resolvedBranch = await this.resolveBranchId(tx, branchId);
      const existing = await tx.messageTemplate.findUnique({
        where: {
          branchId_name_language: {
            branchId: resolvedBranch,
            name: input.name,
            language: input.language,
          },
        },
      });
      if (existing) {
        throw new ValidationFailedError('Template already exists', [
          { field: 'name', message: `Template "${input.name}" (${input.language}) already exists` },
        ]);
      }
      const created = await tx.messageTemplate.create({
        data: {
          branchId: resolvedBranch,
          name: input.name,
          purpose: input.purpose,
          category: input.category,
          language: input.language,
          headerType: input.headerType,
          headerText: input.headerType === 'TEXT' ? (input.headerText ?? null) : null,
          headerMediaUrl:
            input.headerType !== 'NONE' && input.headerType !== 'TEXT'
              ? (input.headerMediaUrl ?? null)
              : null,
          headerFileName:
            input.headerType !== 'NONE' && input.headerType !== 'TEXT'
              ? (input.headerFileName ?? null)
              : null,
          body: input.body,
          footerText: input.footerText ?? null,
          status: 'DRAFT',
          isDefault: input.isDefault,
          createdBy: auth.userId,
          updatedBy: auth.userId,
        },
      });
      return templateDto(created);
    });
  }

  async updateTemplate(auth: AuthContext, id: string, body: unknown): Promise<MessageTemplate> {
    const input = UpsertMessageTemplateRequestSchema.parse(body);
    return this.transactions.run(async (tx) => {
      const existing = await tx.messageTemplate.findUnique({ where: { id } });
      if (!existing) throw new NotFoundError('Message template', id);
      const updated = await tx.messageTemplate.update({
        where: { id },
        data: {
          name: input.name,
          purpose: input.purpose,
          category: input.category,
          language: input.language,
          headerType: input.headerType,
          headerText: input.headerType === 'TEXT' ? (input.headerText ?? null) : null,
          headerMediaUrl:
            input.headerType !== 'NONE' && input.headerType !== 'TEXT'
              ? (input.headerMediaUrl ?? null)
              : null,
          headerFileName:
            input.headerType !== 'NONE' && input.headerType !== 'TEXT'
              ? (input.headerFileName ?? null)
              : null,
          body: input.body,
          footerText: input.footerText ?? null,
          status: 'DRAFT',
          rejectionReason: null,
          isDefault: input.isDefault,
          updatedBy: auth.userId,
        },
      });
      return templateDto(updated);
    });
  }

  async deleteTemplate(id: string): Promise<void> {
    const { existing, wabaId, accessToken } = await this.transactions.run(async (tx) => {
      const tpl = await tx.messageTemplate.findUnique({ where: { id } });
      if (!tpl) throw new NotFoundError('Message template', id);
      const settings = await this.findSettingsForBranch(tx, tpl.branchId);
      return {
        existing: tpl,
        wabaId: settings?.wabaId ?? null,
        accessToken: settings?.accessToken ?? (this.env.WHATSAPP_TOKEN || null),
      };
    });

    if (wabaId && accessToken && (existing.metaTemplateId || existing.status !== 'DRAFT')) {
      const url = `https://graph.facebook.com/${this.env.WHATSAPP_API_VERSION}/${wabaId}/message_templates?name=${encodeURIComponent(existing.name)}`;
      await fetch(url, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${accessToken}` },
      }).catch(() => {});
    }

    await this.transactions.run(async (tx) => {
      await tx.messageTemplate.delete({ where: { id } });
    });
  }

  async submitTemplateToMeta(auth: AuthContext, id: string): Promise<MessageTemplate> {
    const { template, wabaId, accessToken } = await this.transactions.run(async (tx) => {
      const tpl = await tx.messageTemplate.findUnique({ where: { id } });
      if (!tpl) throw new NotFoundError('Message template', id);
      const settings = await this.findSettingsForBranch(tx, tpl.branchId);
      return {
        template: tpl,
        wabaId: settings?.wabaId ?? null,
        accessToken: settings?.accessToken ?? (this.env.WHATSAPP_TOKEN || null),
      };
    });

    if (!wabaId || !accessToken) {
      throw new BusinessRuleError(
        'Connect your WhatsApp Business Account ID (WABA) and Access Token in Settings before submitting templates for Meta approval.',
      );
    }

    const components: Array<Record<string, unknown>> = [];
    if (template.headerType === 'TEXT' && template.headerText) {
      components.push({ type: 'HEADER', format: 'TEXT', text: template.headerText });
    } else if (
      (template.headerType === 'IMAGE' ||
        template.headerType === 'VIDEO' ||
        template.headerType === 'DOCUMENT') &&
      template.headerMediaUrl
    ) {
      const handle = await this.uploadSampleToMeta(
        accessToken,
        template.headerMediaUrl,
        template.headerFileName ?? 'sample',
        template.headerType,
      );
      components.push({
        type: 'HEADER',
        format: template.headerType,
        example: { header_handle: [handle] },
      });
    } else if (template.headerText) {
      components.push({ type: 'HEADER', format: 'TEXT', text: template.headerText });
    }
    const bodyExampleMatches = [...template.body.matchAll(/\{\{\s*(\d+)\s*\}\}/g)];
    const bodyComponent: Record<string, unknown> = { type: 'BODY', text: template.body };
    if (bodyExampleMatches.length > 0) {
      bodyComponent['example'] = {
        body_text: [bodyExampleMatches.map((_, idx) => `Sample ${idx + 1}`)],
      };
    }
    components.push(bodyComponent);
    if (template.footerText) {
      components.push({ type: 'FOOTER', text: template.footerText });
    }

    const url = `https://graph.facebook.com/${this.env.WHATSAPP_API_VERSION}/${wabaId}/message_templates`;
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: template.name,
        category: template.category,
        language: template.language,
        components,
      }),
    });
    const json = (await response.json().catch(() => null)) as
      | { id?: string; status?: string; error?: { message?: string; error_user_msg?: string } }
      | null;
    if (!response.ok) {
      throw new BusinessRuleError(
        json?.error?.error_user_msg ??
          json?.error?.message ??
          `Meta rejected template submission (HTTP ${response.status})`,
      );
    }

    const nextStatus =
      json?.status === 'APPROVED' || json?.status === 'REJECTED' ? json.status : 'PENDING';
    return this.transactions.run(async (tx) => {
      const updated = await tx.messageTemplate.update({
        where: { id },
        data: {
          status: nextStatus,
          metaTemplateId: json?.id ?? template.metaTemplateId,
          rejectionReason: null,
          updatedBy: auth.userId,
        },
      });
      return templateDto(updated);
    });
  }

  async syncTemplatesFromMeta(
    auth: AuthContext,
    branchId?: string,
  ): Promise<MessageTemplateListResponse> {
    const { resolvedBranch, wabaId, accessToken } = await this.transactions.run(async (tx) => {
      const bId = await this.resolveBranchId(tx, branchId);
      const settings = await this.findSettingsForBranch(tx, bId);
      return {
        resolvedBranch: bId,
        wabaId: settings?.wabaId ?? null,
        accessToken: settings?.accessToken ?? (this.env.WHATSAPP_TOKEN || null),
      };
    });

    if (!wabaId || !accessToken) {
      throw new BusinessRuleError(
        'Connect your WhatsApp Business Account ID (WABA) and Access Token in Settings before syncing Meta template approvals.',
      );
    }

    const url = `https://graph.facebook.com/${this.env.WHATSAPP_API_VERSION}/${wabaId}/message_templates?fields=id,name,status,category,language,rejected_reason,components&limit=100`;
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const json = (await response.json().catch(() => null)) as
      | {
          data?: Array<{
            id?: string;
            name?: string;
            status?: string;
            category?: string;
            language?: string;
            rejected_reason?: string;
            components?: Array<{ type?: string; text?: string }>;
          }>;
          error?: { message?: string };
        }
      | null;
    if (!response.ok) {
      throw new BusinessRuleError(
        json?.error?.message ?? `Meta Graph API returned HTTP ${response.status}`,
      );
    }

    await this.transactions.run(async (tx) => {
      for (const item of json?.data ?? []) {
        if (!item.name || !item.language || item.name === 'hello_world') continue;
        const normalizedStatus =
          item.status === 'APPROVED' || item.status === 'REJECTED' || item.status === 'PENDING'
            ? item.status
            : 'DRAFT';
        const bodyText =
          item.components?.find((c) => c.type === 'BODY')?.text ?? 'Synced from Meta';
        const headerText = item.components?.find((c) => c.type === 'HEADER')?.text ?? null;
        const footerText = item.components?.find((c) => c.type === 'FOOTER')?.text ?? null;
        const category =
          item.category === 'MARKETING' || item.category === 'AUTHENTICATION'
            ? item.category
            : 'UTILITY';

        const rejectionReason =
          item.rejected_reason && item.rejected_reason !== 'NONE' ? item.rejected_reason : null;

        await tx.messageTemplate.upsert({
          where: {
            branchId_name_language: {
              branchId: resolvedBranch,
              name: item.name,
              language: item.language,
            },
          },
          update: {
            status: normalizedStatus,
            metaTemplateId: item.id ?? null,
            rejectionReason,
            updatedBy: auth.userId,
          },
          create: {
            branchId: resolvedBranch,
            name: item.name,
            purpose: 'GENERAL',
            category,
            language: item.language,
            headerText,
            body: bodyText,
            footerText,
            status: normalizedStatus,
            metaTemplateId: item.id ?? null,
            rejectionReason,
            createdBy: auth.userId,
            updatedBy: auth.userId,
          },
        });
      }
    });

    return this.listTemplates(resolvedBranch);
  }

  async loadPresetTemplates(auth: AuthContext, branchId?: string): Promise<MessageTemplateListResponse> {
    await this.transactions.run(async (tx) => {
      const resolvedBranch = await this.resolveBranchId(tx, branchId);
      for (const preset of DEFAULT_DEALERSHIP_TEMPLATES) {
        await tx.messageTemplate.upsert({
          where: {
            branchId_name_language: {
              branchId: resolvedBranch,
              name: preset.name,
              language: preset.language,
            },
          },
          update: {},
          create: {
            branchId: resolvedBranch,
            ...preset,
            createdBy: auth.userId,
            updatedBy: auth.userId,
          },
        });
      }
      const settings = await tx.messagingSettings.findUnique({ where: { branchId: resolvedBranch } });
      if (settings) {
        await tx.messagingSettings.update({
          where: { branchId: resolvedBranch },
          data: {
            defaultTemplateName: settings.defaultTemplateName ?? 'moyna_general_update',
            invoiceTemplateName: settings.invoiceTemplateName ?? 'moyna_invoice_share',
            receiptTemplateName: settings.receiptTemplateName ?? 'moyna_receipt_share',
            reminderTemplateName: settings.reminderTemplateName ?? 'moyna_payment_reminder',
          },
        });
      }
    });
    return this.listTemplates(branchId);
  }

  // ---------- Quick Replies ----------

  async listQuickReplies(branchId?: string): Promise<QuickReplyListResponse> {
    return this.transactions.run(async (tx) => {
      const resolvedBranch = await this.resolveBranchId(tx, branchId);
      const rows = await tx.quickReply.findMany({
        where: { branchId: resolvedBranch },
        orderBy: [{ category: 'asc' }, { title: 'asc' }],
      });
      return QuickReplyListResponseSchema.parse({ items: rows.map(quickReplyDto) });
    });
  }

  async createQuickReply(auth: AuthContext, body: unknown, branchId?: string): Promise<QuickReply> {
    const input = UpsertQuickReplyRequestSchema.parse(body);
    return this.transactions.run(async (tx) => {
      const resolvedBranch = await this.resolveBranchId(tx, branchId);
      const created = await tx.quickReply.create({
        data: {
          branchId: resolvedBranch,
          title: input.title,
          shortcut: input.shortcut ?? null,
          body: input.body,
          category: input.category,
          createdBy: auth.userId,
          updatedBy: auth.userId,
        },
      });
      return quickReplyDto(created);
    });
  }

  async updateQuickReply(auth: AuthContext, id: string, body: unknown): Promise<QuickReply> {
    const input = UpsertQuickReplyRequestSchema.parse(body);
    return this.transactions.run(async (tx) => {
      const existing = await tx.quickReply.findUnique({ where: { id } });
      if (!existing) throw new NotFoundError('Quick reply', id);
      const updated = await tx.quickReply.update({
        where: { id },
        data: {
          title: input.title,
          shortcut: input.shortcut ?? null,
          body: input.body,
          category: input.category,
          updatedBy: auth.userId,
        },
      });
      return quickReplyDto(updated);
    });
  }

  async deleteQuickReply(id: string): Promise<void> {
    await this.transactions.run(async (tx) => {
      const existing = await tx.quickReply.findUnique({ where: { id } });
      if (!existing) throw new NotFoundError('Quick reply', id);
      await tx.quickReply.delete({ where: { id } });
    });
  }

  async loadPresetQuickReplies(auth: AuthContext, branchId?: string): Promise<QuickReplyListResponse> {
    await this.transactions.run(async (tx) => {
      const resolvedBranch = await this.resolveBranchId(tx, branchId);
      const existing = await tx.quickReply.findMany({
        where: { branchId: resolvedBranch },
        select: { title: true },
      });
      const existingTitles = new Set(existing.map((r) => r.title));
      for (const preset of DEFAULT_QUICK_REPLIES) {
        if (existingTitles.has(preset.title)) continue;
        await tx.quickReply.create({
          data: {
            branchId: resolvedBranch,
            ...preset,
            createdBy: auth.userId,
            updatedBy: auth.userId,
          },
        });
      }
    });
    return this.listQuickReplies(branchId);
  }

  // ---------- 2-Way Inbox ----------

  private async runInboxTx<T>(fn: (tx: TxClient) => Promise<T>): Promise<T> {
    return this.transactions.run(async (tx) => {
      if (this.contexts.require().isSuperAdmin) {
        await tx.$queryRaw`SELECT set_config('app.is_super', 'true', true)`;
      }
      return fn(tx);
    });
  }

  async listThreads(rawQuery: unknown, branchId?: string): Promise<ThreadListResponse> {
    const query = ThreadListQuerySchema.parse(rawQuery);
    return this.runInboxTx(async (tx) => {
      const where: Prisma.MessageThreadWhereInput = {
        ...(branchId ? { branchId } : {}),
        ...(query.status ? { status: query.status } : {}),
        ...(query.unreadOnly ? { unreadCount: { gt: 0 } } : {}),
        ...(query.q
          ? {
              OR: [
                { contactName: { contains: query.q, mode: 'insensitive' } },
                { phone: { contains: query.q, mode: 'insensitive' } },
                { lastMessagePreview: { contains: query.q, mode: 'insensitive' } },
              ],
            }
          : {}),
      };
      const [rows, total] = await Promise.all([
        tx.messageThread.findMany({
          where,
          orderBy: [{ lastMessageAt: 'desc' }, { id: 'desc' }],
          ...toSkipTake(query),
        }),
        tx.messageThread.count({ where }),
      ]);
      return buildPage(rows.map((row) => threadDto(row)), total, query);
    });
  }

  async startThread(auth: AuthContext, body: unknown, branchId?: string): Promise<MessageThread> {
    const input = StartThreadRequestSchema.parse(body);
    return this.transactions.run(async (tx) => {
      const resolvedBranch = await this.resolveBranchId(tx, branchId);
      let customerId: string | null = null;
      let phone = input.phone ?? '';
      let contactName = input.contactName ?? '';

      if (input.customerId) {
        const customer = await tx.customer.findUnique({
          where: { id: input.customerId },
          select: { id: true, name: true, phone: true },
        });
        if (!customer) throw new NotFoundError('Customer', input.customerId);
        customerId = customer.id;
        phone = phone || customer.phone;
        contactName = contactName || customer.name;
      }

      if (!phone) {
        throw new ValidationFailedError('Enter a phone number', [
          { field: 'phone', message: 'Customer has no phone number' },
        ]);
      }

      const normalizedPhone = phone.replace(/\D/g, '').slice(-10) || phone;
      const existing = await tx.messageThread.findFirst({
        where: {
          branchId: resolvedBranch,
          OR: [{ phone }, { phone: { endsWith: normalizedPhone } }],
        },
      });
      if (existing) return threadDto(existing);

      const created = await tx.messageThread.create({
        data: {
          branchId: resolvedBranch,
          customerId,
          phone,
          contactName: contactName || phone,
          status: 'OPEN',
          createdBy: auth.userId,
          updatedBy: auth.userId,
        },
      });
      return threadDto(created);
    });
  }

  async getThread(id: string): Promise<MessageThread> {
    return this.runInboxTx(async (tx) => {
      const thread = await tx.messageThread.findUnique({
        where: { id },
        include: {
          messages: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], take: 500 },
        },
      });
      if (!thread) throw new NotFoundError('Message thread', id);
      if (thread.unreadCount > 0) {
        await tx.messageThread.update({
          where: { id },
          data: { unreadCount: 0 },
        });
      }
      let customerDue: number | null = null;
      let optedOut = false;
      if (thread.customerId) {
        const dues = await tx.$queryRaw<{ due: Prisma.Decimal }[]>(Prisma.sql`
          SELECT COALESCE(SUM(b.outstanding_value), 0) AS due
          FROM (${balancesSql(Prisma.sql`TRUE`)}) b
          WHERE b.customer_id = ${thread.customerId}::uuid`);
        customerDue = Number(dues[0]?.due ?? 0);
        const opt = await tx.messageOptOut.findUnique({
          where: { customerId: thread.customerId },
          select: { id: true },
        });
        optedOut = Boolean(opt);
      }
      const { messages, ...rest } = thread;
      return threadDto(
        { ...rest, unreadCount: 0 },
        { customerDue, optedOut, messages: messages.map(threadMessageDto) },
      );
    });
  }

  async updateThread(auth: AuthContext, id: string, body: unknown): Promise<MessageThread> {
    const input = UpdateThreadRequestSchema.parse(body);
    return this.runInboxTx(async (tx) => {
      const existing = await tx.messageThread.findUnique({ where: { id } });
      if (!existing) throw new NotFoundError('Message thread', id);
      const updated = await tx.messageThread.update({
        where: { id },
        data: {
          ...(input.status ? { status: input.status } : {}),
          ...(input.markRead ? { unreadCount: 0 } : {}),
          updatedBy: auth.userId,
        },
      });
      return threadDto(updated);
    });
  }

  async sendThreadMessage(auth: AuthContext, id: string, body: unknown): Promise<ThreadMessage> {
    const input = SendThreadMessageRequestSchema.parse(body);
    const context = await this.runInboxTx(async (tx) => {
      const thread = await tx.messageThread.findUnique({ where: { id } });
      if (!thread) throw new NotFoundError('Message thread', id);
      const { client, countryCode } = await this.resolveWhatsAppClient(tx, thread.branchId);
      const tpl =
        input.kind === 'TEMPLATE' && input.templateName
          ? await tx.messageTemplate.findFirst({
              where: { branchId: thread.branchId, name: input.templateName },
              select: {
                name: true,
                language: true,
                body: true,
                headerType: true,
                headerMediaUrl: true,
                headerFileName: true,
              },
            })
          : null;
      return { thread, client, countryCode, tpl };
    });

    if (!context.client.configured) {
      throw new BusinessRuleError(
        'WhatsApp is not connected yet. Configure it in Messages → Settings before sending chat replies.',
      );
    }

    const to = toWhatsAppNumber(context.thread.phone, context.countryCode);
    const headerMedia =
      context.tpl &&
      (context.tpl.headerType === 'IMAGE' ||
        context.tpl.headerType === 'VIDEO' ||
        context.tpl.headerType === 'DOCUMENT') &&
      context.tpl.headerMediaUrl
        ? {
            type: context.tpl.headerType as 'IMAGE' | 'VIDEO' | 'DOCUMENT',
            url: context.tpl.headerMediaUrl,
            ...(context.tpl.headerFileName ? { fileName: context.tpl.headerFileName } : {}),
          }
        : undefined;
    let sent;
    try {
      sent =
        input.kind === 'TEMPLATE'
          ? await context.client.sendTemplate(
              to,
              input.body,
              'GENERAL',
              input.templateName ?? context.tpl?.name,
              context.tpl?.language,
              context.tpl?.body,
              headerMedia,
            )
          : await context.client.sendText(to, input.body);
    } catch (error) {
      throw new BusinessRuleError(
        error instanceof Error ? error.message : 'Could not send WhatsApp message',
      );
    }

    return this.runInboxTx(async (tx) => {
      const now = new Date();
      const created = await tx.threadMessage.create({
        data: {
          branchId: context.thread.branchId,
          threadId: context.thread.id,
          customerId: context.thread.customerId,
          direction: 'OUTBOUND',
          channel: 'WHATSAPP',
          kind: input.kind,
          body: input.body,
          templateName: input.templateName ?? null,
          status: 'SENT',
          providerMessageId: sent.messageId,
          sentBy: auth.userId,
          sentAt: now,
        },
      });
      await tx.messageThread.update({
        where: { id: context.thread.id },
        data: {
          lastMessageAt: now,
          lastMessagePreview: input.body.slice(0, 140),
          unreadCount: 0,
          updatedBy: auth.userId,
        },
      });
      return threadMessageDto(created);
    });
  }

  async sendThreadMedia(
    auth: AuthContext,
    id: string,
    params: { fileName: string; mimeType: string; bytes: Buffer; caption?: string },
  ): Promise<ThreadMessage> {
    if (!params.bytes || params.bytes.length === 0) {
      throw new ValidationFailedError('Attach a file', [
        { field: 'file', message: 'Choose a non-empty image, video, or document' },
      ]);
    }
    if (params.bytes.length > 16 * 1024 * 1024) {
      throw new ValidationFailedError('File is too large', [
        { field: 'file', message: 'WhatsApp media must be at most 16 MB' },
      ]);
    }
    const kind: 'IMAGE' | 'VIDEO' | 'DOCUMENT' = params.mimeType.startsWith('image/')
      ? 'IMAGE'
      : params.mimeType.startsWith('video/')
        ? 'VIDEO'
        : 'DOCUMENT';

    const context = await this.runInboxTx(async (tx) => {
      const thread = await tx.messageThread.findUnique({ where: { id } });
      if (!thread) throw new NotFoundError('Message thread', id);
      const { client, countryCode } = await this.resolveWhatsAppClient(tx, thread.branchId);
      return { thread, client, countryCode };
    });

    if (!context.client.configured) {
      throw new BusinessRuleError(
        'WhatsApp is not connected yet. Configure it in Messages → Settings before sending files.',
      );
    }

    const to = toWhatsAppNumber(context.thread.phone, context.countryCode);
    let sent;
    try {
      sent = await context.client.sendMedia(
        to,
        kind,
        { bytes: params.bytes, fileName: params.fileName, mimeType: params.mimeType },
        params.caption,
      );
    } catch (error) {
      throw new BusinessRuleError(
        error instanceof Error ? error.message : 'Could not send WhatsApp media',
      );
    }

    return this.runInboxTx(async (tx) => {
      const now = new Date();
      const bodyText = params.caption?.trim() || `[${kind}: ${params.fileName}]`;
      const created = await tx.threadMessage.create({
        data: {
          branchId: context.thread.branchId,
          threadId: context.thread.id,
          customerId: context.thread.customerId,
          direction: 'OUTBOUND',
          channel: 'WHATSAPP',
          kind,
          body: bodyText,
          fileName: params.fileName,
          status: 'SENT',
          providerMessageId: sent.messageId,
          sentBy: auth.userId,
          sentAt: now,
        },
      });
      await tx.messageThread.update({
        where: { id: context.thread.id },
        data: {
          lastMessageAt: now,
          lastMessagePreview: bodyText.slice(0, 140),
          unreadCount: 0,
          updatedBy: auth.userId,
        },
      });
      return threadMessageDto(created);
    });
  }

  /**
   * Logs an outbound automatic, document, template, or bulk WhatsApp message into the Inbox
   * (`message_threads` + `thread_messages`) so staff see all customer communications in one place.
   */
  async recordOutboundThreadMessage(
    tx: Pick<TxClient, 'messageThread' | 'threadMessage' | 'customer'>,
    params: {
      branchId: string;
      customerId?: string | null;
      phone: string;
      contactName?: string | null;
      kind: 'TEXT' | 'DOCUMENT' | 'TEMPLATE';
      body: string;
      templateName?: string | null;
      fileName?: string | null;
      status: 'SENT' | 'FAILED';
      providerMessageId?: string | null;
      error?: string | null;
      sentBy?: string | null;
    },
  ): Promise<void> {
    const digits = params.phone.replace(/\D/g, '');
    const last10 = digits.slice(-10);
    const canonicalPhone = last10 || params.phone.trim();
    if (!canonicalPhone) return;

    const existing = await tx.messageThread.findFirst({
      where: {
        branchId: params.branchId,
        ...(last10 ? { phone: { endsWith: last10 } } : { phone: canonicalPhone }),
      },
      orderBy: { lastMessageAt: 'desc' },
    });

    const now = new Date();
    const preview = params.body.trim() || (params.fileName ? `[${params.fileName}]` : 'Message');
    let threadId = existing?.id;

    if (!threadId) {
      let resolvedName = params.contactName?.trim() || '';
      if (!resolvedName && params.customerId) {
        const cust = await tx.customer.findUnique({
          where: { id: params.customerId },
          select: { name: true },
        });
        resolvedName = cust?.name ?? '';
      }
      const createdThread = await tx.messageThread.create({
        data: {
          branchId: params.branchId,
          customerId: params.customerId ?? null,
          phone: canonicalPhone,
          contactName: resolvedName || canonicalPhone,
          status: 'OPEN',
          unreadCount: 0,
          lastMessageAt: now,
          lastMessagePreview: preview.slice(0, 140),
          createdBy: params.sentBy ?? null,
          updatedBy: params.sentBy ?? null,
        },
      });
      threadId = createdThread.id;
    } else {
      await tx.messageThread.update({
        where: { id: threadId },
        data: {
          lastMessageAt: now,
          lastMessagePreview: preview.slice(0, 140),
          ...(params.customerId && !existing?.customerId ? { customerId: params.customerId } : {}),
          updatedBy: params.sentBy ?? null,
        },
      });
    }

    await tx.threadMessage.create({
      data: {
        branchId: params.branchId,
        threadId,
        customerId: params.customerId ?? existing?.customerId ?? null,
        direction: 'OUTBOUND',
        channel: 'WHATSAPP',
        kind: params.kind,
        body: params.body,
        templateName: params.templateName ?? null,
        fileName: params.fileName ?? null,
        status: params.status,
        providerMessageId: params.providerMessageId ?? null,
        error: params.error ?? null,
        sentBy: params.sentBy ?? null,
        sentAt: now,
      },
    });
  }

  async uploadTemplateMedia(params: {
    fileName: string;
    mimeType: string;
    bytes: Buffer;
    origin: string;
  }): Promise<{ mediaUrl: string; fileName: string; mimeType: string }> {
    if (!params.bytes || params.bytes.length === 0) {
      throw new ValidationFailedError('Attach a file', [
        { field: 'file', message: 'Choose a non-empty file' },
      ]);
    }
    if (params.bytes.length > 16 * 1024 * 1024) {
      throw new ValidationFailedError('File is too large', [
        { field: 'file', message: 'File must be at most 16 MB' },
      ]);
    }
    const safeName = params.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storageKey = `messaging-media/${randomUUID()}-${safeName}`;
    await this.storage.put(storageKey, params.bytes, params.mimeType);
    const encodedKey = encodeURIComponent(storageKey);
    const base = params.origin.replace(/\/+$/, '');
    return {
      mediaUrl: `${base}/api/messages/media?key=${encodedKey}&mime=${encodeURIComponent(params.mimeType)}`,
      fileName: safeName,
      mimeType: params.mimeType,
    };
  }

  async readMediaFile(key: string): Promise<Buffer> {
    if (!key.startsWith('messaging-media/')) throw new ForbiddenError('Invalid media key');
    const obj = await this.storage.get(key);
    if (!obj) throw new NotFoundError('Media file', key);
    return obj.body;
  }

  private async uploadSampleToMeta(
    accessToken: string,
    mediaUrl: string,
    fileName: string,
    headerType: 'IMAGE' | 'VIDEO' | 'DOCUMENT',
  ): Promise<string> {
    const defaultMime =
      headerType === 'IMAGE'
        ? 'image/jpeg'
        : headerType === 'VIDEO'
          ? 'video/mp4'
          : 'application/pdf';
    let bytes: Buffer;
    let mimeType: string;

    const urlObj = new URL(mediaUrl);
    const keyParam = urlObj.searchParams.get('key');
    if (keyParam && keyParam.startsWith('messaging-media/')) {
      const obj = await this.storage.get(keyParam);
      if (!obj) throw new NotFoundError('Media file', keyParam);
      bytes = obj.body;
      mimeType = obj.contentType || urlObj.searchParams.get('mime') || defaultMime;
    } else {
      const downloaded = await fetch(mediaUrl);
      if (!downloaded.ok) {
        throw new BusinessRuleError(`Could not fetch header media URL (HTTP ${downloaded.status})`);
      }
      bytes = Buffer.from(await downloaded.arrayBuffer());
      mimeType = downloaded.headers.get('content-type') ?? defaultMime;
    }

    const startRes = await fetch(
      `https://graph.facebook.com/${this.env.WHATSAPP_API_VERSION}/app/uploads?file_name=${encodeURIComponent(fileName)}&file_length=${bytes.length}&file_type=${encodeURIComponent(mimeType)}`,
      { method: 'POST', headers: { Authorization: `Bearer ${accessToken}` } },
    );
    const startJson = (await startRes.json().catch(() => null)) as {
      id?: string;
      error?: { message?: string };
    } | null;
    if (!startRes.ok || !startJson?.id) {
      throw new BusinessRuleError(
        startJson?.error?.message ?? 'Could not start Meta media upload session',
      );
    }

    const uploadRes = await fetch(
      `https://graph.facebook.com/${this.env.WHATSAPP_API_VERSION}/${startJson.id}`,
      {
        method: 'POST',
        headers: {
          Authorization: `OAuth ${accessToken}`,
          file_offset: '0',
          'Content-Type': mimeType,
        },
        body: new Uint8Array(bytes),
      },
    );
    const uploadJson = (await uploadRes.json().catch(() => null)) as {
      h?: string;
      error?: { message?: string };
    } | null;
    if (!uploadRes.ok || !uploadJson?.h) {
      throw new BusinessRuleError(
        uploadJson?.error?.message ?? 'Meta did not return a media handle for the template header',
      );
    }
    return uploadJson.h;
  }

  // ---------- Meta Webhook ----------

  async verifyWebhook(mode?: string, token?: string, challenge?: string): Promise<string> {
    if (mode !== 'subscribe' || !token || !challenge) {
      throw new ForbiddenError('Invalid webhook verification parameters');
    }
    const matched = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.is_super', 'true', true)`;
      const settings = await tx.messagingSettings.findFirst({
        where: { verifyToken: token },
        select: { id: true },
      });
      return Boolean(settings);
    });
    if (!matched) {
      throw new ForbiddenError('Webhook verify token does not match');
    }
    return challenge;
  }

  async handleWebhook(
    signatureHeader: string | undefined,
    rawBody: Buffer | string | undefined,
    payload: unknown,
  ): Promise<{ received: true }> {
    const entries = ((payload as { entry?: unknown[] } | null)?.entry ?? []) as Array<{
      changes?: Array<{
        field?: string;
        value?: {
          event?: string;
          message_template_id?: string | number;
          message_template_name?: string;
          message_template_language?: string;
          reason?: string;
          metadata?: { phone_number_id?: string };
          contacts?: Array<{ wa_id?: string; profile?: { name?: string } }>;
          messages?: Array<{
            id?: string;
            from?: string;
            timestamp?: string;
            type?: string;
            text?: { body?: string };
          }>;
          statuses?: Array<{
            id?: string;
            status?: string;
            timestamp?: string;
            errors?: Array<{ title?: string; message?: string }>;
          }>;
        };
      }>;
    }>;

    const inboundFollowups: Array<{ branchId: string; customerId: string | null; phone: string }> =
      [];

    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.is_super', 'true', true)`;
      for (const entry of entries) {
        for (const change of entry.changes ?? []) {
          const value = change.value;
          if (!value) continue;
          const phoneNumberId = value.metadata?.phone_number_id;
          const settings = phoneNumberId
            ? await tx.messagingSettings.findFirst({ where: { phoneNumberId } })
            : await tx.messagingSettings.findFirst({ where: { whatsappEnabled: true } });

          if (settings?.appSecret && rawBody) {
            const expected =
              'sha256=' +
              createHmac('sha256', settings.appSecret).update(rawBody).digest('hex');
            const actual = signatureHeader ?? '';
            const valid =
              expected.length === actual.length &&
              timingSafeEqual(Buffer.from(expected), Buffer.from(actual));
            if (!valid) throw new ForbiddenError('Invalid Meta webhook signature');
          }

          // 0. Automatic template approval status updates
          if (change.field === 'message_template_status_update' && value.message_template_name) {
            const ev = (value.event ?? '').toUpperCase();
            const nextStatus =
              ev === 'APPROVED' || ev === 'REJECTED' || ev === 'PENDING' ? ev : undefined;
            if (nextStatus) {
              await tx.messageTemplate.updateMany({
                where: {
                  name: value.message_template_name,
                  ...(value.message_template_language
                    ? { language: value.message_template_language }
                    : {}),
                },
                data: {
                  status: nextStatus,
                  rejectionReason:
                    nextStatus === 'REJECTED' ? (value.reason ?? 'Rejected by Meta') : null,
                  ...(value.message_template_id
                    ? { metaTemplateId: String(value.message_template_id) }
                    : {}),
                },
              });
            }
            continue;
          }

          // 1. Update delivery/read/failed statuses
          for (const st of value.statuses ?? []) {
            if (!st.id || !st.status) continue;
            const upper = st.status.toUpperCase();
            const now = st.timestamp ? new Date(Number(st.timestamp) * 1000) : new Date();
            const errorMsg = st.errors?.[0]?.message ?? st.errors?.[0]?.title ?? null;

            if (upper === 'DELIVERED' || upper === 'READ' || upper === 'FAILED') {
              await tx.messageDelivery.updateMany({
                where: { providerMessageId: st.id },
                data: {
                  status: upper,
                  ...(upper === 'DELIVERED' ? { deliveredAt: now } : {}),
                  ...(upper === 'READ' ? { readAt: now } : {}),
                  ...(upper === 'FAILED' && errorMsg ? { error: errorMsg.slice(0, 500) } : {}),
                },
              });
              await tx.threadMessage.updateMany({
                where: { providerMessageId: st.id },
                data: {
                  status: upper,
                  ...(upper === 'DELIVERED' ? { deliveredAt: now } : {}),
                  ...(upper === 'READ' ? { readAt: now } : {}),
                  ...(upper === 'FAILED' && errorMsg ? { error: errorMsg.slice(0, 500) } : {}),
                },
              });
            }
          }

          // 2. Store inbound customer messages
          const branchId =
            settings?.branchId ??
            (await tx.branch.findFirst({ orderBy: { createdAt: 'asc' }, select: { id: true } }))?.id;
          if (!branchId) continue;

          const contactNameByWa = new Map(
            (value.contacts ?? []).map((c) => [c.wa_id ?? '', c.profile?.name ?? '']),
          );

          for (const msg of value.messages ?? []) {
            if (!msg.from) continue;
            const last10 = msg.from.replace(/\D/g, '').slice(-10);
            const customer = last10
              ? await tx.customer.findFirst({
                  where: { phone: { endsWith: last10 } },
                  select: { id: true, name: true, phone: true },
                })
              : null;
            const bodyText =
              msg.text?.body ?? `[${(msg.type ?? 'message').toUpperCase()} received]`;
            const msgTime = msg.timestamp ? new Date(Number(msg.timestamp) * 1000) : new Date();
            const contactName =
              customer?.name ?? (contactNameByWa.get(msg.from) || msg.from);

            const existingThread = await tx.messageThread.findFirst({
              where: {
                branchId,
                OR: [{ phone: msg.from }, ...(last10 ? [{ phone: { endsWith: last10 } }] : [])],
              },
            });

            const thread = existingThread
              ? await tx.messageThread.update({
                  where: { id: existingThread.id },
                  data: {
                    lastInboundAt: msgTime,
                    lastMessageAt: msgTime,
                    lastMessagePreview: bodyText.slice(0, 140),
                    unreadCount: { increment: 1 },
                    status: 'OPEN',
                    ...(customer && !existingThread.customerId ? { customerId: customer.id } : {}),
                  },
                })
              : await tx.messageThread.create({
                  data: {
                    branchId,
                    customerId: customer?.id ?? null,
                    phone: customer?.phone ?? msg.from,
                    contactName,
                    status: 'OPEN',
                    unreadCount: 1,
                    lastInboundAt: msgTime,
                    lastMessageAt: msgTime,
                    lastMessagePreview: bodyText.slice(0, 140),
                  },
                });

            await tx.threadMessage.create({
              data: {
                branchId,
                threadId: thread.id,
                customerId: thread.customerId,
                direction: 'INBOUND',
                channel: 'WHATSAPP',
                kind: 'TEXT',
                body: bodyText,
                status: 'DELIVERED',
                providerMessageId: msg.id ?? null,
                sentAt: msgTime,
                deliveredAt: msgTime,
              },
            });
            inboundFollowups.push({
              branchId,
              customerId: thread.customerId,
              phone: thread.phone,
            });
          }
        }
      }
    });

    for (const item of inboundFollowups) {
      await this.autoMessaging?.deliverPendingDocumentsForCustomer?.(
        item.branchId,
        item.customerId,
        item.phone,
      );
    }

    return { received: true };
  }
}
