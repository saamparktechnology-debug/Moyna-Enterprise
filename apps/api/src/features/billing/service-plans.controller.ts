import { Body, Controller, Get, Inject, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { ServicePlanListResponseSchema, ServicePlanSchema, toOpenApiSchema } from '@erp/contracts';
import type { ServicePlan, ServicePlanListResponse } from '@erp/contracts';
import type { AuthContext } from '../auth/auth.types.js';
import { CurrentAuth, RequirePermission } from '../auth/decorators.js';
import { ServicePlansService } from './service-plans.service.js';

@ApiTags('billing')
@ApiCookieAuth()
@Controller('service-plans')
export class ServicePlansController {
  constructor(@Inject(ServicePlansService) private readonly plans: ServicePlansService) {}

  @RequirePermission('invoices.view')
  @Get()
  @ApiOkResponse({ schema: toOpenApiSchema(ServicePlanListResponseSchema) })
  list(@Query('activeOnly') activeOnly?: string): Promise<ServicePlanListResponse> {
    return this.plans.list(activeOnly === 'true');
  }

  @RequirePermission('items.manage')
  @Post()
  @ApiCreatedResponse({ schema: toOpenApiSchema(ServicePlanSchema) })
  create(@CurrentAuth() auth: AuthContext, @Body() body: unknown): Promise<ServicePlan> {
    return this.plans.create(auth, body);
  }

  @RequirePermission('items.manage')
  @Patch(':id')
  @ApiOkResponse({ schema: toOpenApiSchema(ServicePlanSchema) })
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
  ): Promise<ServicePlan> {
    return this.plans.update(auth, id, body);
  }
}
