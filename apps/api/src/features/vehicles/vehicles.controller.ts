import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import {
  VehicleSaleListResponseSchema,
  VehicleSaleSchema,
  toOpenApiSchema,
} from '@erp/contracts';
import type { VehicleSale, VehicleSaleListResponse } from '@erp/contracts';
import type { AuthContext } from '../auth/auth.types.js';
import { CurrentAuth, RequirePermission } from '../auth/decorators.js';
import { VehiclesService } from './vehicles.service.js';

@ApiTags('vehicles')
@ApiCookieAuth()
@Controller('vehicles')
export class VehiclesController {
  constructor(@Inject(VehiclesService) private readonly vehicles: VehiclesService) {}

  @RequirePermission('invoices.view')
  @Get()
  @ApiOkResponse({ schema: toOpenApiSchema(VehicleSaleListResponseSchema) })
  list(@Query() query: Record<string, unknown>): Promise<VehicleSaleListResponse> {
    return this.vehicles.list(query);
  }

  @RequirePermission('invoices.view')
  @Get(':id')
  @ApiOkResponse({ schema: toOpenApiSchema(VehicleSaleSchema) })
  get(@Param('id', new ParseUUIDPipe()) id: string): Promise<VehicleSale> {
    return this.vehicles.get(id);
  }

  @RequirePermission('invoices.create')
  @Patch(':id/insurance')
  @ApiOkResponse({ schema: toOpenApiSchema(VehicleSaleSchema) })
  updateInsurance(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
  ): Promise<VehicleSale> {
    return this.vehicles.updateInsurance(auth, id, body);
  }

  @RequirePermission('invoices.create')
  @Patch(':id/registration')
  @ApiOkResponse({ schema: toOpenApiSchema(VehicleSaleSchema) })
  updateRegistration(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
  ): Promise<VehicleSale> {
    return this.vehicles.updateRegistration(auth, id, body);
  }

  @RequirePermission('invoices.create')
  @Patch(':id/finance')
  @ApiOkResponse({ schema: toOpenApiSchema(VehicleSaleSchema) })
  updateFinance(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
  ): Promise<VehicleSale> {
    return this.vehicles.updateFinance(auth, id, body);
  }

  @RequirePermission('invoices.create')
  @Post(':id/deliver')
  @ApiOkResponse({ schema: toOpenApiSchema(VehicleSaleSchema) })
  deliver(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
  ): Promise<VehicleSale> {
    return this.vehicles.deliver(auth, id, body);
  }

  @RequirePermission('invoices.view')
  @Get(':id/registration-pdf')
  async registrationPdf(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Res() res: Response,
  ): Promise<void> {
    const { pdf, filename } = await this.vehicles.registrationPdf(id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(pdf);
  }
}
