import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiCookieAuth, ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { TradeInListResponseSchema, TradeInSchema, toOpenApiSchema } from '@erp/contracts';
import type { TradeIn, TradeInListResponse } from '@erp/contracts';
import type { AuthContext } from '../auth/auth.types.js';
import { CurrentAuth, RequirePermission } from '../auth/decorators.js';
import { TradeInsService } from './trade-ins.service.js';

@ApiTags('trade-ins')
@ApiCookieAuth()
@Controller('trade-ins')
export class TradeInsController {
  constructor(@Inject(TradeInsService) private readonly tradeIns: TradeInsService) {}

  @RequirePermission('invoices.view')
  @Get()
  @ApiOkResponse({ schema: toOpenApiSchema(TradeInListResponseSchema) })
  list(@Query() query: Record<string, unknown>): Promise<TradeInListResponse> {
    return this.tradeIns.list(query);
  }

  @RequirePermission('invoices.view')
  @Get(':id')
  @ApiOkResponse({ schema: toOpenApiSchema(TradeInSchema) })
  get(@Param('id', new ParseUUIDPipe()) id: string): Promise<TradeIn> {
    return this.tradeIns.get(id);
  }

  @RequirePermission('exchanges.request')
  @Post()
  @ApiCreatedResponse({ schema: toOpenApiSchema(TradeInSchema) })
  request(@CurrentAuth() auth: AuthContext, @Body() body: unknown): Promise<TradeIn> {
    return this.tradeIns.request(auth, body);
  }

  @RequirePermission('exchanges.request')
  @Post(':id/cancel')
  @HttpCode(200)
  @ApiOkResponse({ schema: toOpenApiSchema(TradeInSchema) })
  cancel(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
  ): Promise<TradeIn> {
    return this.tradeIns.cancel(auth, id, body);
  }

  @RequirePermission('exchanges.approve')
  @Post(':id/approve')
  @HttpCode(200)
  @ApiOkResponse({ schema: toOpenApiSchema(TradeInSchema) })
  approve(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
  ): Promise<TradeIn> {
    return this.tradeIns.approve(auth, id, body);
  }

  @RequirePermission('exchanges.approve')
  @Post(':id/reject')
  @HttpCode(200)
  @ApiOkResponse({ schema: toOpenApiSchema(TradeInSchema) })
  reject(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
  ): Promise<TradeIn> {
    return this.tradeIns.reject(auth, id, body);
  }

  @RequirePermission('exchanges.approve')
  @Post(':id/payout')
  @HttpCode(200)
  @ApiOkResponse({ schema: toOpenApiSchema(TradeInSchema) })
  recordPayout(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
  ): Promise<TradeIn> {
    return this.tradeIns.recordPayout(auth, id, body);
  }
}
