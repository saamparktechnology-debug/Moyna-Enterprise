import { Module, forwardRef } from '@nestjs/common';
import { BatteriesModule } from '../batteries/batteries.module.js';
import { BrokersModule } from '../brokers/brokers.module.js';
import { MessagingModule } from '../messaging/messaging.module.js';
import { QuotationsModule } from '../quotations/quotations.module.js';
import { StockModule } from '../stock/stock.module.js';
import { BillingController } from './billing.controller.js';
import { CreditNotesController } from './credit-notes.controller.js';
import { CreditNotesService } from './credit-notes.service.js';
import { BillingService } from './billing.service.js';
import { ServicePlansController } from './service-plans.controller.js';
import { ServicePlansService } from './service-plans.service.js';

@Module({
  imports: [
    StockModule,
    BatteriesModule,
    BrokersModule,
    QuotationsModule,
    forwardRef(() => MessagingModule),
  ],
  controllers: [BillingController, CreditNotesController, ServicePlansController],
  providers: [BillingService, CreditNotesService, ServicePlansService],
  exports: [BillingService, CreditNotesService, ServicePlansService],
})
export class BillingModule {}
