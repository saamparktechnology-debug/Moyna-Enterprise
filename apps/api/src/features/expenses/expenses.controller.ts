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
} from '@nestjs/common';
import { ApiCookieAuth, ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  ExpenseCategoryListResponseSchema,
  ExpenseCategorySchema,
  ExpenseListResponseSchema,
  ExpenseSchema,
  ExpenseSummarySchema,
  RecurringExpenseListResponseSchema,
  RecurringExpenseSchema,
  toOpenApiSchema,
} from '@erp/contracts';
import type {
  Expense,
  ExpenseCategory,
  ExpenseCategoryListResponse,
  ExpenseListResponse,
  ExpenseSummary,
  RecurringExpense,
  RecurringExpenseListResponse,
} from '@erp/contracts';
import type { AuthContext } from '../auth/auth.types.js';
import { CurrentAuth, RequirePermission } from '../auth/decorators.js';
import { ExpensesService } from './expenses.service.js';

@ApiTags('expenses')
@ApiCookieAuth()
@Controller('expenses')
export class ExpensesController {
  constructor(@Inject(ExpensesService) private readonly expenses: ExpensesService) {}

  @RequirePermission('payments.view')
  @Get('summary')
  @ApiOkResponse({ schema: toOpenApiSchema(ExpenseSummarySchema) })
  summary(): Promise<ExpenseSummary> {
    return this.expenses.summary();
  }

  @RequirePermission('payments.view')
  @Get('categories')
  @ApiOkResponse({ schema: toOpenApiSchema(ExpenseCategoryListResponseSchema) })
  listCategories(@Query('activeOnly') activeOnly?: string): Promise<ExpenseCategoryListResponse> {
    return this.expenses.listCategories(activeOnly === 'true');
  }

  @RequirePermission('payments.create')
  @Post('categories')
  @ApiCreatedResponse({ schema: toOpenApiSchema(ExpenseCategorySchema) })
  createCategory(
    @CurrentAuth() auth: AuthContext,
    @Body() body: unknown,
  ): Promise<ExpenseCategory> {
    return this.expenses.createCategory(auth, body);
  }

  @RequirePermission('payments.create')
  @Patch('categories/:id')
  @ApiOkResponse({ schema: toOpenApiSchema(ExpenseCategorySchema) })
  updateCategory(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
  ): Promise<ExpenseCategory> {
    return this.expenses.updateCategory(auth, id, body);
  }

  @RequirePermission('payments.view')
  @Get('recurring')
  @ApiOkResponse({ schema: toOpenApiSchema(RecurringExpenseListResponseSchema) })
  listRecurring(): Promise<RecurringExpenseListResponse> {
    return this.expenses.listRecurring();
  }

  @RequirePermission('payments.create')
  @Post('recurring')
  @ApiCreatedResponse({ schema: toOpenApiSchema(RecurringExpenseSchema) })
  createRecurring(
    @CurrentAuth() auth: AuthContext,
    @Body() body: unknown,
  ): Promise<RecurringExpense> {
    return this.expenses.createRecurring(auth, body);
  }

  @RequirePermission('payments.create')
  @Patch('recurring/:id')
  @ApiOkResponse({ schema: toOpenApiSchema(RecurringExpenseSchema) })
  updateRecurring(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
  ): Promise<RecurringExpense> {
    return this.expenses.updateRecurring(auth, id, body);
  }

  @RequirePermission('payments.view')
  @Get()
  @ApiOkResponse({ schema: toOpenApiSchema(ExpenseListResponseSchema) })
  list(@Query() query: Record<string, unknown>): Promise<ExpenseListResponse> {
    return this.expenses.list(query);
  }

  @RequirePermission('payments.create')
  @Post()
  @ApiCreatedResponse({ schema: toOpenApiSchema(ExpenseSchema) })
  create(@CurrentAuth() auth: AuthContext, @Body() body: unknown): Promise<Expense> {
    return this.expenses.create(auth, body);
  }

  @RequirePermission('payments.create')
  @Post(':id/pay')
  @ApiOkResponse({ schema: toOpenApiSchema(ExpenseSchema) })
  pay(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
  ): Promise<Expense> {
    return this.expenses.pay(auth, id, body);
  }

  @RequirePermission('payments.create')
  @Post(':id/skip')
  @ApiOkResponse({ schema: toOpenApiSchema(ExpenseSchema) })
  skip(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
  ): Promise<Expense> {
    return this.expenses.skip(auth, id, body);
  }
}
