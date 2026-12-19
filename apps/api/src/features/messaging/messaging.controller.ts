import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ApiCookieAuth, ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  BulkPreviewSchema,
  MessageOptOutListResponseSchema,
  MessageOptOutSchema,
  MessageCampaignListResponseSchema,
  MessageCampaignSchema,
  MessageTemplateListResponseSchema,
  MessageTemplateSchema,
  MessageThreadSchema,
  MessagingSettingsSchema,
  MessagingStatusSchema,
  QuickReplyListResponseSchema,
  QuickReplySchema,
  ThreadListResponseSchema,
  ThreadMessageSchema,
  toOpenApiSchema,
} from '@erp/contracts';
import type {
  BulkPreview,
  MessageCampaign,
  MessageCampaignListResponse,
  MessageOptOut,
  MessageOptOutListResponse,
  MessageTemplate,
  MessageTemplateListResponse,
  MessageThread,
  MessagingSettings,
  MessagingStatus,
  QuickReply,
  QuickReplyListResponse,
  ThreadListResponse,
  ThreadMessage,
} from '@erp/contracts';
import type { AuthContext } from '../auth/auth.types.js';
import { CurrentAuth, Public, RequirePermission, SkipCsrf } from '../auth/decorators.js';
import { MessagingService } from './messaging.service.js';
import { MessagingWorkspaceService } from './messaging-workspace.service.js';

@ApiTags('Messages')
@ApiCookieAuth()
@Controller('messages')
export class MessagingController {
  constructor(
    @Inject(MessagingService) private readonly messaging: MessagingService,
    @Inject(MessagingWorkspaceService) private readonly workspace: MessagingWorkspaceService,
  ) {}

  /** Whether WhatsApp and email are set up. */
  @RequirePermission('messages.send')
  @Get('status')
  @ApiOkResponse({ schema: toOpenApiSchema(MessagingStatusSchema) })
  status(): Promise<MessagingStatus> {
    return this.messaging.status();
  }

  /** Sends an invoice or a receipt to the customer as a PDF, by WhatsApp or email. */
  @RequirePermission('messages.send')
  @Post('documents')
  @ApiCreatedResponse({ schema: toOpenApiSchema(MessageCampaignSchema) })
  sendDocument(@CurrentAuth() auth: AuthContext, @Body() body: unknown): Promise<MessageCampaign> {
    return this.messaging.sendDocument(auth, body);
  }

  @RequirePermission('messages.bulk')
  @Post('bulk/preview')
  @HttpCode(200)
  @ApiOkResponse({ schema: toOpenApiSchema(BulkPreviewSchema) })
  preview(@Body() body: unknown): Promise<BulkPreview> {
    return this.messaging.preview(body);
  }

  /** Makes a bulk message and its list of people. Nothing is sent until the campaign is sent. */
  @RequirePermission('messages.bulk')
  @Post('bulk')
  @ApiCreatedResponse({ schema: toOpenApiSchema(MessageCampaignSchema) })
  createBulk(@CurrentAuth() auth: AuthContext, @Body() body: unknown): Promise<MessageCampaign> {
    return this.messaging.createBulk(auth, body);
  }

  @RequirePermission('messages.bulk')
  @Get('campaigns')
  @ApiOkResponse({ schema: toOpenApiSchema(MessageCampaignListResponseSchema) })
  list(@Query() query: Record<string, unknown>): Promise<MessageCampaignListResponse> {
    return this.messaging.listCampaigns(query);
  }

  @RequirePermission('messages.bulk')
  @Get('campaigns/:id')
  @ApiOkResponse({ schema: toOpenApiSchema(MessageCampaignSchema) })
  get(@Param('id', new ParseUUIDPipe()) id: string): Promise<MessageCampaign> {
    return this.messaging.get(id);
  }

  /** Sends the next few waiting messages of a campaign; call again until none are waiting. */
  @RequirePermission('messages.bulk')
  @Post('campaigns/:id/send')
  @HttpCode(200)
  @ApiOkResponse({ schema: toOpenApiSchema(MessageCampaignSchema) })
  send(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<MessageCampaign> {
    return this.messaging.send(auth, id);
  }

  /** Customers who asked not to get bulk messages. */
  @RequirePermission('messages.bulk')
  @Get('opt-outs')
  @ApiOkResponse({ schema: toOpenApiSchema(MessageOptOutListResponseSchema) })
  optOuts(): Promise<MessageOptOutListResponse> {
    return this.messaging.listOptOuts();
  }

  @RequirePermission('messages.bulk')
  @Post('opt-outs')
  @ApiCreatedResponse({ schema: toOpenApiSchema(MessageOptOutSchema) })
  addOptOut(@CurrentAuth() auth: AuthContext, @Body() body: unknown): Promise<MessageOptOut> {
    return this.messaging.addOptOut(auth, body);
  }

  @RequirePermission('messages.bulk')
  @Delete('opt-outs/:customerId')
  @ApiOkResponse({ schema: toOpenApiSchema(MessageOptOutListResponseSchema) })
  removeOptOut(
    @Param('customerId', new ParseUUIDPipe()) customerId: string,
  ): Promise<MessageOptOutListResponse> {
    return this.messaging.removeOptOut(customerId);
  }

  @RequirePermission('messages.bulk')
  @Post('campaigns/:id/retry')
  @HttpCode(200)
  @ApiOkResponse({ schema: toOpenApiSchema(MessageCampaignSchema) })
  retry(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<MessageCampaign> {
    return this.messaging.retryFailed(auth, id);
  }

  // ---------- 2-Way Inbox ----------

  @RequirePermission('messages.send')
  @Get('threads')
  @ApiOkResponse({ schema: toOpenApiSchema(ThreadListResponseSchema) })
  listThreads(@Query() query: Record<string, unknown>): Promise<ThreadListResponse> {
    return this.workspace.listThreads(
      query,
      typeof query['branchId'] === 'string' ? query['branchId'] : undefined,
    );
  }

  @RequirePermission('messages.send')
  @Post('threads')
  @ApiCreatedResponse({ schema: toOpenApiSchema(MessageThreadSchema) })
  startThread(@CurrentAuth() auth: AuthContext, @Body() body: unknown): Promise<MessageThread> {
    return this.workspace.startThread(auth, body);
  }

  @RequirePermission('messages.send')
  @Get('threads/:id')
  @ApiOkResponse({ schema: toOpenApiSchema(MessageThreadSchema) })
  getThread(@Param('id', new ParseUUIDPipe()) id: string): Promise<MessageThread> {
    return this.workspace.getThread(id);
  }

  @RequirePermission('messages.send')
  @Patch('threads/:id')
  @ApiOkResponse({ schema: toOpenApiSchema(MessageThreadSchema) })
  updateThread(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
  ): Promise<MessageThread> {
    return this.workspace.updateThread(auth, id, body);
  }

  @RequirePermission('messages.send')
  @Post('threads/:id/messages')
  @ApiCreatedResponse({ schema: toOpenApiSchema(ThreadMessageSchema) })
  sendThreadMessage(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
  ): Promise<ThreadMessage> {
    return this.workspace.sendThreadMessage(auth, id, body);
  }

  @RequirePermission('messages.send')
  @Post('threads/:id/media')
  @ApiCreatedResponse({ schema: toOpenApiSchema(ThreadMessageSchema) })
  sendThreadMedia(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query('fileName') fileName: string | undefined,
    @Query('caption') caption: string | undefined,
    @Headers('content-type') contentType: string | undefined,
    @Body() body: unknown,
    @Req() req: RawBodyRequest<Request>,
  ): Promise<ThreadMessage> {
    const bytes = Buffer.isBuffer(body)
      ? body
      : Buffer.isBuffer(req.rawBody)
        ? req.rawBody
        : Buffer.alloc(0);
    return this.workspace.sendThreadMedia(auth, id, {
      fileName: fileName?.trim() || 'attachment',
      mimeType: contentType?.split(';')[0]?.trim() || 'application/octet-stream',
      bytes,
      caption,
    });
  }

  @RequirePermission('messages.bulk')
  @Post('media/upload')
  uploadTemplateMedia(
    @Query('fileName') fileName: string | undefined,
    @Headers('content-type') contentType: string | undefined,
    @Headers('origin') origin: string | undefined,
    @Body() body: unknown,
    @Req() req: RawBodyRequest<Request>,
  ): Promise<{ mediaUrl: string; fileName: string; mimeType: string }> {
    const bytes = Buffer.isBuffer(body)
      ? body
      : Buffer.isBuffer(req.rawBody)
        ? req.rawBody
        : Buffer.alloc(0);
    const fallbackOrigin = `${req.protocol}://${req.get('host') ?? 'localhost:3000'}`;
    return this.workspace.uploadTemplateMedia({
      fileName: fileName?.trim() || 'sample',
      mimeType: contentType?.split(';')[0]?.trim() || 'application/octet-stream',
      bytes,
      origin: origin || fallbackOrigin,
    });
  }

  @Public()
  @Get('media')
  async getMediaFile(
    @Query('key') key: string | undefined,
    @Query('mime') mime: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    if (!key) {
      res.status(400).send('Missing key');
      return;
    }
    const bytes = await this.workspace.readMediaFile(key);
    res
      .status(200)
      .type(mime || 'application/octet-stream')
      .setHeader('Cache-Control', 'public, max-age=86400')
      .send(bytes);
  }

  // ---------- Templates ----------

  @RequirePermission('messages.send')
  @Get('templates')
  @ApiOkResponse({ schema: toOpenApiSchema(MessageTemplateListResponseSchema) })
  listTemplates(@Query('branchId') branchId?: string): Promise<MessageTemplateListResponse> {
    return this.workspace.listTemplates(branchId);
  }

  @RequirePermission('messages.bulk')
  @Post('templates')
  @ApiCreatedResponse({ schema: toOpenApiSchema(MessageTemplateSchema) })
  createTemplate(@CurrentAuth() auth: AuthContext, @Body() body: unknown): Promise<MessageTemplate> {
    return this.workspace.createTemplate(auth, body);
  }

  @RequirePermission('messages.bulk')
  @Post('templates/presets')
  @ApiOkResponse({ schema: toOpenApiSchema(MessageTemplateListResponseSchema) })
  loadPresetTemplates(@CurrentAuth() auth: AuthContext): Promise<MessageTemplateListResponse> {
    return this.workspace.loadPresetTemplates(auth);
  }

  @RequirePermission('messages.bulk')
  @Post('templates/sync')
  @HttpCode(200)
  @ApiOkResponse({ schema: toOpenApiSchema(MessageTemplateListResponseSchema) })
  syncTemplates(@CurrentAuth() auth: AuthContext): Promise<MessageTemplateListResponse> {
    return this.workspace.syncTemplatesFromMeta(auth);
  }

  @RequirePermission('messages.bulk')
  @Post('templates/:id/submit')
  @HttpCode(200)
  @ApiOkResponse({ schema: toOpenApiSchema(MessageTemplateSchema) })
  submitTemplate(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<MessageTemplate> {
    return this.workspace.submitTemplateToMeta(auth, id);
  }

  @RequirePermission('messages.bulk')
  @Post('dues/send-reminders')
  @HttpCode(200)
  @ApiOkResponse({ schema: toOpenApiSchema(MessageCampaignSchema) })
  sendDueReminders(
    @CurrentAuth() auth: AuthContext,
    @Body() body: { branchId?: string } | undefined,
  ): Promise<MessageCampaign> {
    return this.messaging.sendDueReminders(auth, body?.branchId);
  }

  @RequirePermission('messages.bulk')
  @Patch('templates/:id')
  @ApiOkResponse({ schema: toOpenApiSchema(MessageTemplateSchema) })
  updateTemplate(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
  ): Promise<MessageTemplate> {
    return this.workspace.updateTemplate(auth, id, body);
  }

  @RequirePermission('messages.bulk')
  @Delete('templates/:id')
  @HttpCode(204)
  deleteTemplate(@Param('id', new ParseUUIDPipe()) id: string): Promise<void> {
    return this.workspace.deleteTemplate(id);
  }

  // ---------- Quick Replies ----------

  @RequirePermission('messages.send')
  @Get('quick-replies')
  @ApiOkResponse({ schema: toOpenApiSchema(QuickReplyListResponseSchema) })
  listQuickReplies(@Query('branchId') branchId?: string): Promise<QuickReplyListResponse> {
    return this.workspace.listQuickReplies(branchId);
  }

  @RequirePermission('messages.send')
  @Post('quick-replies')
  @ApiCreatedResponse({ schema: toOpenApiSchema(QuickReplySchema) })
  createQuickReply(@CurrentAuth() auth: AuthContext, @Body() body: unknown): Promise<QuickReply> {
    return this.workspace.createQuickReply(auth, body);
  }

  @RequirePermission('messages.send')
  @Post('quick-replies/presets')
  @ApiOkResponse({ schema: toOpenApiSchema(QuickReplyListResponseSchema) })
  loadPresetQuickReplies(@CurrentAuth() auth: AuthContext): Promise<QuickReplyListResponse> {
    return this.workspace.loadPresetQuickReplies(auth);
  }

  @RequirePermission('messages.send')
  @Patch('quick-replies/:id')
  @ApiOkResponse({ schema: toOpenApiSchema(QuickReplySchema) })
  updateQuickReply(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
  ): Promise<QuickReply> {
    return this.workspace.updateQuickReply(auth, id, body);
  }

  @RequirePermission('messages.send')
  @Delete('quick-replies/:id')
  @HttpCode(204)
  deleteQuickReply(@Param('id', new ParseUUIDPipe()) id: string): Promise<void> {
    return this.workspace.deleteQuickReply(id);
  }

  // ---------- Settings ----------

  @RequirePermission('messages.bulk')
  @Get('settings')
  @ApiOkResponse({ schema: toOpenApiSchema(MessagingSettingsSchema) })
  getSettings(@Query('branchId') branchId?: string): Promise<MessagingSettings> {
    return this.workspace.getSettings(branchId);
  }

  @RequirePermission('messages.bulk')
  @Patch('settings')
  @ApiOkResponse({ schema: toOpenApiSchema(MessagingSettingsSchema) })
  updateSettings(@CurrentAuth() auth: AuthContext, @Body() body: unknown): Promise<MessagingSettings> {
    return this.workspace.updateSettings(auth, body);
  }

  @RequirePermission('messages.bulk')
  @Post('settings/test')
  @HttpCode(200)
  testConnection(): Promise<{ ok: boolean; message: string }> {
    return this.workspace.testWhatsAppConnection();
  }

  // ---------- Meta WhatsApp Webhook ----------

  @Public()
  @Get('webhook')
  verifyWebhook(
    @Query('hub.mode') mode?: string,
    @Query('hub.verify_token') token?: string,
    @Query('hub.challenge') challenge?: string,
  ): Promise<string> {
    return this.workspace.verifyWebhook(mode, token, challenge);
  }

  @Public()
  @SkipCsrf()
  @Post('webhook')
  @HttpCode(200)
  handleWebhook(
    @Headers('x-hub-signature-256') signature: string | undefined,
    @Req() req: RawBodyRequest<Request>,
    @Body() body: unknown,
  ): Promise<{ received: true }> {
    return this.workspace.handleWebhook(signature, req.rawBody, body);
  }
}
